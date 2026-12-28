import "server-only";
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import {
  activeTimers,
  dayEntryOverrides,
  holidays,
  projects,
  tasks,
  timeEntries,
  timesheets,
  users,
  workspaces,
} from "@/db/schema";
import {
  acknowledgeOverlapSchema,
  calendarDateSchema,
  createManualEntrySchema,
  softDeleteEntrySchema,
  startTimerSchema,
  stopTimerSchema,
  timerVersionSchema,
  updateActiveTimerSchema,
  updateEntrySchema,
} from "@/lib/schemas";
import {
  computeDurationSeconds,
  getLocalDateForTimeZone,
  getWeekStartForDate,
  isWeekend,
} from "@/lib/time";
import type { WorkspaceContext } from "@/server/auth";
import { AppError } from "@/server/shared/errors";
import { parseInput } from "@/server/shared/validation";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type TimedEntryInput = ReturnType<typeof createManualEntrySchema.parse>;

async function lockUser(tx: Transaction, userId: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
}

async function getWorkspaceSettings(tx: Transaction, workspaceId: string) {
  const [workspace] = await tx
    .select({
      id: workspaces.id,
      weekStart: workspaces.weekStart,
      overlapPolicy: workspaces.overlapPolicy,
      maxTimerHours: workspaces.maxTimerHours,
      approvalsRequired: workspaces.approvalsRequired,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  if (!workspace) {
    throw new AppError("NOT_FOUND", 404, "Workspace not found.");
  }
  return workspace;
}

async function getUserTimeZone(tx: Transaction, userId: string): Promise<string> {
  const [user] = await tx
    .select({ timeZone: users.timeZone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    throw new AppError("UNAUTHENTICATED", 401, "Session is no longer valid.");
  }
  return user.timeZone;
}

function localDateFor(date: Date, timeZone: string): string {
  try {
    return getLocalDateForTimeZone(date, timeZone);
  } catch (error) {
    if (error instanceof RangeError) {
      throw new AppError("VALIDATION_FAILED", 422, "The time zone is invalid.");
    }
    throw error;
  }
}

async function validateEntryTarget(
  tx: Transaction,
  workspaceId: string,
  projectId: string,
  taskId: string | null | undefined,
  existingTarget?: { projectId: string; taskId: string | null }
) {
  const [project] = await tx
    .select({
      id: projects.id,
      archivedAt: projects.archivedAt,
      taskRequired: projects.taskRequired,
      billableDefault: projects.billableDefault,
    })
    .from(projects)
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", 404, "Project not found in this workspace.");
  }
  if (project.archivedAt && projectId !== existingTarget?.projectId) {
    throw new AppError("PROJECT_ARCHIVED", 422, "Archived projects cannot receive new time.");
  }
  if (
    project.taskRequired &&
    !taskId &&
    (!existingTarget ||
      existingTarget.projectId !== projectId ||
      existingTarget.taskId !== taskId)
  ) {
    throw new AppError("VALIDATION_FAILED", 422, "Select a task for this project.");
  }

  if (taskId) {
    const [task] = await tx
      .select({ id: tasks.id, archivedAt: tasks.archivedAt })
      .from(tasks)
      .where(and(eq(tasks.projectId, projectId), eq(tasks.id, taskId)))
      .limit(1);

    if (!task) {
      throw new AppError("NOT_FOUND", 404, "Task not found in this project.");
    }
    if (task.archivedAt && taskId !== existingTarget?.taskId) {
      throw new AppError("TASK_ARCHIVED", 422, "Archived tasks cannot receive new time.");
    }
  }
  return project;
}

async function ensureTimesheet(
  tx: Transaction,
  workspaceId: string,
  userId: string,
  localDate: string
) {
  const workspace = await getWorkspaceSettings(tx, workspaceId);
  const weekStart = getWeekStartForDate(localDate, workspace.weekStart);

  await tx
    .insert(timesheets)
    .values({ workspaceId, userId, weekStart })
    .onConflictDoNothing({
      target: [timesheets.workspaceId, timesheets.userId, timesheets.weekStart],
    });

  const [timesheet] = await tx
    .select()
    .from(timesheets)
    .where(
      and(
        eq(timesheets.workspaceId, workspaceId),
        eq(timesheets.userId, userId),
        eq(timesheets.weekStart, weekStart)
      )
    )
    .limit(1);

  if (!timesheet) {
    throw new AppError("INTERNAL", 500, "Could not load the timesheet for this entry.");
  }
  return { timesheet, workspace };
}

async function assertDateEditable(
  tx: Transaction,
  ctx: WorkspaceContext,
  localDate: string
) {
  const [holiday] = await tx
    .select({ id: holidays.id })
    .from(holidays)
    .where(
      and(
        eq(holidays.workspaceId, ctx.workspaceId),
        eq(holidays.holidayDate, localDate)
      )
    )
    .limit(1);

  if (!isWeekend(localDate) && !holiday) return;

  const [override] = await tx
    .select({ id: dayEntryOverrides.id })
    .from(dayEntryOverrides)
    .where(
      and(
        eq(dayEntryOverrides.workspaceId, ctx.workspaceId),
        eq(dayEntryOverrides.overrideDate, localDate),
        eq(dayEntryOverrides.userId, ctx.userId)
      )
    )
    .limit(1);

  if (!override) {
    throw new AppError(
      "DATE_LOCKED",
      409,
      "Weekends and holidays are locked. Ask an admin to enable this date."
    );
  }
}

async function assertManualRangeEditable(
  tx: Transaction,
  ctx: WorkspaceContext,
  startAt: Date,
  endAt: Date,
  timeZone: string
) {
  const firstDate = localDateFor(startAt, timeZone);
  const lastDate = localDateFor(new Date(endAt.getTime() - 1), timeZone);
  const date = new Date(`${firstDate}T00:00:00.000Z`);
  const last = new Date(`${lastDate}T00:00:00.000Z`);

  while (date <= last) {
    await assertDateEditable(tx, ctx, date.toISOString().slice(0, 10));
    date.setUTCDate(date.getUTCDate() + 1);
  }
}

async function getOverlappingEntries(
  tx: Transaction,
  userId: string,
  startAt: Date,
  endAt: Date,
  excludeEntryId?: string
) {
  return tx
    .select({
      id: timeEntries.id,
      startAt: timeEntries.startAt,
      endAt: timeEntries.endAt,
    })
    .from(timeEntries)
    .where(
      and(
        eq(timeEntries.userId, userId),
        isNull(timeEntries.deletedAt),
        isNotNull(timeEntries.startAt),
        isNotNull(timeEntries.endAt),
        lt(timeEntries.startAt, endAt),
        gt(timeEntries.endAt, startAt),
        ...(excludeEntryId ? [ne(timeEntries.id, excludeEntryId)] : [])
      )
    );
}

async function refreshOverlapFlags(
  tx: Transaction,
  userId: string,
  entryIds: string[]
) {
  for (const entryId of new Set(entryIds)) {
    const [entry] = await tx
      .select({
        id: timeEntries.id,
        startAt: timeEntries.startAt,
        endAt: timeEntries.endAt,
        hasOverlap: timeEntries.hasOverlap,
        overlapAckNote: timeEntries.overlapAckNote,
      })
      .from(timeEntries)
      .where(and(eq(timeEntries.id, entryId), isNull(timeEntries.deletedAt)))
      .limit(1);

    if (!entry?.startAt || !entry.endAt) continue;
    const overlaps = await getOverlappingEntries(
      tx,
      userId,
      entry.startAt,
      entry.endAt,
      entry.id
    );
    const hasOverlap = overlaps.length > 0;
    if (hasOverlap === entry.hasOverlap && (hasOverlap || !entry.overlapAckNote)) continue;

    await tx
      .update(timeEntries)
      .set({
        hasOverlap,
        overlapAckNote: hasOverlap ? entry.overlapAckNote : null,
        version: sql`${timeEntries.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(timeEntries.id, entry.id));
  }
}

async function assertDailyLimit(
  tx: Transaction,
  userId: string,
  localDate: string,
  durationSeconds: number,
  excludeEntryId?: string
) {
  const rows = await tx
    .select({
      id: timeEntries.id,
      durationSeconds: timeEntries.durationSeconds,
    })
    .from(timeEntries)
    .where(
      and(
        eq(timeEntries.userId, userId),
        eq(timeEntries.localDate, localDate),
        isNull(timeEntries.deletedAt),
        ...(excludeEntryId ? [ne(timeEntries.id, excludeEntryId)] : [])
      )
    );

  const existingSeconds = rows.reduce((total, row) => total + row.durationSeconds, 0);
  if (existingSeconds + durationSeconds > 86400) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "The total time recorded for this date cannot exceed 24 hours."
    );
  }
}

async function createEntry(
  tx: Transaction,
  ctx: WorkspaceContext,
  input: {
    projectId: string;
    taskId: string | null;
    description: string;
    billable: boolean;
    startAt: Date;
    endAt: Date;
    timeZone: string;
    source: "timer" | "manual";
    autoStopped?: boolean;
    allowLockedTimesheet?: boolean;
  }
) {
  const durationSeconds = computeDurationSeconds(input.startAt, input.endAt);
  if (durationSeconds < 1 || durationSeconds > 86400) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "Entry duration must be between 1 second and 24 hours."
    );
  }

  const localDate = localDateFor(input.startAt, input.timeZone);
  const { timesheet, workspace } = await ensureTimesheet(
    tx,
    ctx.workspaceId,
    ctx.userId,
    localDate
  );

  let needsReview = Boolean(input.autoStopped);
  if (timesheet.status !== "open" && timesheet.status !== "rejected") {
    if (!input.allowLockedTimesheet) {
      throw new AppError("TIMESHEET_LOCKED", 409, "This week's timesheet is read-only.");
    }
    needsReview = true;
  }

  if (input.source === "timer") {
    const endLocalDate = localDateFor(new Date(input.endAt.getTime() - 1), input.timeZone);
    if (endLocalDate !== localDate) needsReview = true;
  }

  if (input.source === "timer") {
    const [holiday] = await tx
      .select({ id: holidays.id })
      .from(holidays)
      .where(
        and(
          eq(holidays.workspaceId, ctx.workspaceId),
          eq(holidays.holidayDate, localDate)
        )
      )
      .limit(1);
    if (isWeekend(localDate) || holiday) {
      const [override] = await tx
        .select({ id: dayEntryOverrides.id })
        .from(dayEntryOverrides)
        .where(
          and(
            eq(dayEntryOverrides.workspaceId, ctx.workspaceId),
            eq(dayEntryOverrides.overrideDate, localDate),
            eq(dayEntryOverrides.userId, ctx.userId)
          )
        )
        .limit(1);
      if (!override) needsReview = true;
    }
  }

  await assertDailyLimit(tx, ctx.userId, localDate, durationSeconds);
  const overlaps = await getOverlappingEntries(
    tx,
    ctx.userId,
    input.startAt,
    input.endAt
  );

  if (overlaps.length > 0 && input.source === "manual" && workspace.overlapPolicy === "reject") {
    throw new AppError("OVERLAP", 409, "This entry overlaps another time entry.", {
      conflictingEntryIds: overlaps.map((entry) => entry.id),
    });
  }

  const [entry] = await tx
    .insert(timeEntries)
    .values({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      projectId: input.projectId,
      taskId: input.taskId,
      timesheetId: timesheet.id,
      description: input.description,
      startAt: input.startAt,
      endAt: input.endAt,
      durationSeconds,
      localDate,
      timeZone: input.timeZone,
      billable: input.billable,
      source: input.source,
      hasOverlap: overlaps.length > 0,
      autoStopped: input.autoStopped ?? false,
      needsReview,
      createdBy: ctx.userId,
    })
    .returning();

  if (!entry) {
    throw new AppError("INTERNAL", 500, "Could not save the time entry.");
  }

  if (overlaps.length > 0) {
    await tx
      .update(timeEntries)
      .set({
        hasOverlap: true,
        version: sql`${timeEntries.version} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(timeEntries.userId, ctx.userId),
          isNull(timeEntries.deletedAt),
          inArray(
            timeEntries.id,
            overlaps.map((overlap) => overlap.id)
          )
        )
      );
  }

  return { entry, warning: overlaps.length > 0 ? "OVERLAP" as const : needsReview ? "NEEDS_REVIEW" as const : undefined };
}

async function stopTimerInTransaction(
  tx: Transaction,
  ctx: WorkspaceContext,
  timer: typeof activeTimers.$inferSelect,
  requestedEndAt?: Date
) {
  const settings = await getWorkspaceSettings(tx, timer.workspaceId);
  const now = new Date();
  const exceededDay = computeDurationSeconds(timer.startedAt, now) > 86400;
  const maxStopAt = new Date(
    timer.startedAt.getTime() + settings.maxTimerHours * 60 * 60 * 1000
  );
  const endAt = exceededDay ? maxStopAt : requestedEndAt ?? now;
  if (endAt <= timer.startedAt || endAt > now) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "Stop time must be after the start time and cannot be in the future."
    );
  }

  const currentCtx = { ...ctx, workspaceId: timer.workspaceId };
  const result = await createEntry(tx, currentCtx, {
    projectId: timer.projectId,
    taskId: timer.taskId,
    description: timer.description,
    billable: timer.billable,
    startAt: timer.startedAt,
    endAt,
    timeZone: timer.timeZone,
    source: "timer",
    autoStopped: exceededDay,
    allowLockedTimesheet: true,
  });

  await tx
    .delete(activeTimers)
    .where(
      and(
        eq(activeTimers.userId, timer.userId),
        eq(activeTimers.version, timer.version)
      )
    );
  return result;
}

export async function getActiveTimer(ctx: WorkspaceContext) {
  const [timer] = await db
    .select()
    .from(activeTimers)
    .where(eq(activeTimers.userId, ctx.userId))
    .limit(1);
  return timer ?? null;
}

export async function getTrackingProjects(ctx: WorkspaceContext) {
  const [[user], [workspace]] = await Promise.all([
    db
      .select({ timeZone: users.timeZone })
      .from(users)
      .where(eq(users.id, ctx.userId))
      .limit(1),
    db
      .select({ weekStart: workspaces.weekStart })
      .from(workspaces)
      .where(eq(workspaces.id, ctx.workspaceId))
      .limit(1),
  ]);
  if (!user) {
    throw new AppError("UNAUTHENTICATED", 401, "Session is no longer valid.");
  }
  if (!workspace) {
    throw new AppError("NOT_FOUND", 404, "Workspace not found.");
  }

  const rows = await db
    .select({
      projectId: projects.id,
      projectName: projects.name,
      projectCode: projects.code,
      projectColor: projects.color,
      billableDefault: projects.billableDefault,
      taskRequired: projects.taskRequired,
      taskId: tasks.id,
      taskName: tasks.name,
    })
    .from(projects)
    .leftJoin(
      tasks,
      and(
        eq(tasks.projectId, projects.id),
        isNull(tasks.archivedAt)
      )
    )
    .where(
      and(
        eq(projects.workspaceId, ctx.workspaceId),
        isNull(projects.archivedAt)
      )
    )
    .orderBy(asc(projects.name), asc(tasks.name));

  const projectMap = new Map<
    string,
    {
      id: string;
      name: string;
      code: string | null;
      color: string;
      billableDefault: boolean;
      taskRequired: boolean;
      tasks: Array<{ id: string; name: string }>;
    }
  >();

  for (const row of rows) {
    let project = projectMap.get(row.projectId);
    if (!project) {
      project = {
        id: row.projectId,
        name: row.projectName,
        code: row.projectCode,
        color: row.projectColor,
        billableDefault: row.billableDefault,
        taskRequired: row.taskRequired,
        tasks: [],
      };
      projectMap.set(project.id, project);
    }
    if (row.taskId && row.taskName) {
      project.tasks.push({ id: row.taskId, name: row.taskName });
    }
  }

  return { timeZone: user.timeZone, weekStart: workspace.weekStart, projects: [...projectMap.values()] };
}

export async function startTimer(ctx: WorkspaceContext, rawInput: unknown) {
  const input = parseInput(startTimerSchema, rawInput);

  return db.transaction(async (tx) => {
    await lockUser(tx, ctx.userId);
    const [existingTimer] = await tx
      .select()
      .from(activeTimers)
      .where(eq(activeTimers.userId, ctx.userId))
      .for("update")
      .limit(1);

    if (existingTimer && input.onRunning === "fail") {
      throw new AppError(
        "TIMER_ALREADY_RUNNING",
        409,
        "A timer is already running.",
        { timer: existingTimer }
      );
    }

    const [userTimeZone] = await tx
      .select({ timeZone: users.timeZone })
      .from(users)
      .where(eq(users.id, ctx.userId))
      .limit(1);
    if (!userTimeZone) {
      throw new AppError("UNAUTHENTICATED", 401, "Session is no longer valid.");
    }

    const project = await validateEntryTarget(
      tx,
      ctx.workspaceId,
      input.projectId,
      input.taskId
    );
    const now = new Date();
    const localDate = localDateFor(now, userTimeZone.timeZone);
    await assertDateEditable(tx, ctx, localDate);

    let switchedEntry: Awaited<ReturnType<typeof stopTimerInTransaction>>["entry"] | undefined;
    if (existingTimer) {
      const stopped = await stopTimerInTransaction(tx, ctx, existingTimer, now);
      switchedEntry = stopped.entry;
    }

    const [timer] = await tx
      .insert(activeTimers)
      .values({
        userId: ctx.userId,
        workspaceId: ctx.workspaceId,
        projectId: input.projectId,
        taskId: input.taskId ?? null,
        description: input.description,
        billable: input.billable ?? project.billableDefault,
        startedAt: now,
        timeZone: userTimeZone.timeZone,
      })
      .returning();

    if (!timer) {
      throw new AppError("INTERNAL", 500, "Could not start the timer.");
    }
    return { timer, ...(switchedEntry ? { switchedEntry } : {}) };
  });
}

export async function stopTimer(ctx: WorkspaceContext, rawInput: unknown) {
  const input = parseInput(stopTimerSchema, rawInput);
  return db.transaction(async (tx) => {
    await lockUser(tx, ctx.userId);
    const [timer] = await tx
      .select()
      .from(activeTimers)
      .where(eq(activeTimers.userId, ctx.userId))
      .for("update")
      .limit(1);

    if (!timer) {
      throw new AppError("TIMER_NOT_RUNNING", 409, "There is no running timer to stop.");
    }
    if (timer.version !== input.expectedVersion) {
      throw new AppError("VERSION_CONFLICT", 409, "The timer changed on another device.", {
        current: timer,
      });
    }

    return stopTimerInTransaction(
      tx,
      { ...ctx, workspaceId: timer.workspaceId },
      timer,
      input.endAt ? new Date(input.endAt) : undefined
    );
  });
}

export async function updateActiveTimer(ctx: WorkspaceContext, rawInput: unknown) {
  const input = parseInput(updateActiveTimerSchema, rawInput);
  return db.transaction(async (tx) => {
    await lockUser(tx, ctx.userId);
    const [timer] = await tx
      .select()
      .from(activeTimers)
      .where(eq(activeTimers.userId, ctx.userId))
      .for("update")
      .limit(1);

    if (!timer) {
      throw new AppError("TIMER_NOT_RUNNING", 409, "There is no running timer to update.");
    }
    if (timer.version !== input.expectedVersion) {
      throw new AppError("VERSION_CONFLICT", 409, "The timer changed on another device.", {
        current: timer,
      });
    }

    const projectId = input.projectId ?? timer.projectId;
    const taskId = input.taskId === undefined ? timer.taskId : input.taskId;
    await validateEntryTarget(tx, timer.workspaceId, projectId, taskId);

    const startedAt = input.startedAt ? new Date(input.startedAt) : timer.startedAt;
    const now = new Date();
    if (startedAt > now || computeDurationSeconds(startedAt, now) > 86400) {
      throw new AppError(
        "VALIDATION_FAILED",
        422,
        "Timer start time cannot be in the future or more than 24 hours ago."
      );
    }
    await assertDateEditable(
      tx,
      { ...ctx, workspaceId: timer.workspaceId },
      localDateFor(startedAt, timer.timeZone)
    );

    const [updated] = await tx
      .update(activeTimers)
      .set({
        projectId,
        taskId,
        description: input.description ?? timer.description,
        billable: input.billable ?? timer.billable,
        startedAt,
        version: timer.version + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(activeTimers.userId, ctx.userId),
          eq(activeTimers.version, input.expectedVersion)
        )
      )
      .returning();

    if (!updated) {
      throw new AppError("VERSION_CONFLICT", 409, "The timer changed on another device.");
    }
    return { timer: updated };
  });
}

export async function discardTimer(ctx: WorkspaceContext, rawInput: unknown) {
  const input = parseInput(timerVersionSchema, rawInput);
  return db.transaction(async (tx) => {
    await lockUser(tx, ctx.userId);
    const [timer] = await tx
      .select()
      .from(activeTimers)
      .where(eq(activeTimers.userId, ctx.userId))
      .for("update")
      .limit(1);

    if (!timer) {
      throw new AppError("TIMER_NOT_RUNNING", 409, "There is no running timer to discard.");
    }
    if (timer.version !== input.expectedVersion) {
      throw new AppError("VERSION_CONFLICT", 409, "The timer changed on another device.", {
        current: timer,
      });
    }
    await tx
      .delete(activeTimers)
      .where(
        and(
          eq(activeTimers.userId, ctx.userId),
          eq(activeTimers.version, input.expectedVersion)
        )
      );
    return { discarded: true as const };
  });
}

export async function getTodayEntries(ctx: WorkspaceContext, rawLocalDate: unknown) {
  const localDate = parseInput(calendarDateSchema, rawLocalDate);
  const entries = await db
    .select({
      id: timeEntries.id,
      workspaceId: timeEntries.workspaceId,
      userId: timeEntries.userId,
      projectId: timeEntries.projectId,
      projectName: projects.name,
      taskId: timeEntries.taskId,
      taskName: tasks.name,
      timesheetId: timeEntries.timesheetId,
      description: timeEntries.description,
      startAt: timeEntries.startAt,
      endAt: timeEntries.endAt,
      durationSeconds: timeEntries.durationSeconds,
      localDate: timeEntries.localDate,
      timeZone: timeEntries.timeZone,
      billable: timeEntries.billable,
      source: timeEntries.source,
      hasOverlap: timeEntries.hasOverlap,
      overlapAckNote: timeEntries.overlapAckNote,
      autoStopped: timeEntries.autoStopped,
      needsReview: timeEntries.needsReview,
      version: timeEntries.version,
    })
    .from(timeEntries)
    .innerJoin(projects, eq(projects.id, timeEntries.projectId))
    .leftJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .where(
      and(
        eq(timeEntries.workspaceId, ctx.workspaceId),
        eq(timeEntries.userId, ctx.userId),
        eq(timeEntries.localDate, localDate),
        isNull(timeEntries.deletedAt)
      )
    )
    .orderBy(asc(timeEntries.startAt), asc(timeEntries.createdAt));

  return {
    entries,
    totalSeconds: entries.reduce((sum, entry) => sum + entry.durationSeconds, 0),
  };
}

async function validateManualInput(
  tx: Transaction,
  ctx: WorkspaceContext,
  input: TimedEntryInput,
  excludeEntryId?: string,
  existingTarget?: { projectId: string; taskId: string | null }
) {
  const profileTimeZone = await getUserTimeZone(tx, ctx.userId);
  if (input.timeZone !== profileTimeZone) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "Use the time zone configured in your profile."
    );
  }

  const startAt = new Date(input.startAt);
  const endAt = new Date(input.endAt);
  if (endAt <= startAt) {
    throw new AppError("VALIDATION_FAILED", 422, "End time must be after start time.");
  }
  if (endAt.getTime() > Date.now() + 5 * 60 * 1000) {
    throw new AppError("VALIDATION_FAILED", 422, "End time cannot be more than five minutes in the future.");
  }
  const durationSeconds = computeDurationSeconds(startAt, endAt);
  if (durationSeconds < 1 || durationSeconds > 86400) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "Entry duration must be between 1 second and 24 hours."
    );
  }

  const project = await validateEntryTarget(
    tx,
    ctx.workspaceId,
    input.projectId,
    input.taskId,
    existingTarget
  );
  const localDate = localDateFor(startAt, profileTimeZone);
  const workspace = await getWorkspaceSettings(tx, ctx.workspaceId);
  const weekStart = getWeekStartForDate(localDate, workspace.weekStart);

  await assertManualRangeEditable(tx, ctx, startAt, endAt, profileTimeZone);
  await assertDailyLimit(tx, ctx.userId, localDate, durationSeconds, excludeEntryId);
  return {
    startAt,
    endAt,
    durationSeconds,
    localDate,
    project,
    workspace,
    weekStart,
  };
}

export async function createManualEntry(ctx: WorkspaceContext, rawInput: unknown) {
  const input = parseInput(createManualEntrySchema, rawInput);
  return db.transaction(async (tx) => {
    await lockUser(tx, ctx.userId);
    const validated = await validateManualInput(tx, ctx, input);
    const { timesheet } = await ensureTimesheet(
      tx,
      ctx.workspaceId,
      ctx.userId,
      validated.localDate
    );
    if (timesheet.status !== "open" && timesheet.status !== "rejected") {
      throw new AppError("TIMESHEET_LOCKED", 409, "This week's timesheet is read-only.");
    }

    const result = await createEntry(tx, ctx, {
      projectId: input.projectId,
      taskId: input.taskId ?? null,
      description: input.description,
      billable: input.billable,
      startAt: validated.startAt,
      endAt: validated.endAt,
      timeZone: input.timeZone,
      source: "manual",
    });
    return { entry: result.entry, warning: result.warning };
  });
}

export async function updateEntry(ctx: WorkspaceContext, rawInput: unknown) {
  const input = parseInput(updateEntrySchema, rawInput);
  return db.transaction(async (tx) => {
    await lockUser(tx, ctx.userId);
    const [entry] = await tx
      .select()
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.id, input.entryId),
          eq(timeEntries.workspaceId, ctx.workspaceId),
          eq(timeEntries.userId, ctx.userId),
          isNull(timeEntries.deletedAt)
        )
      )
      .for("update")
      .limit(1);

    if (!entry) {
      throw new AppError("NOT_FOUND", 404, "Time entry not found.");
    }
    if (entry.version !== input.expectedVersion) {
      throw new AppError("VERSION_CONFLICT", 409, "The entry changed on another device.", {
        current: entry,
      });
    }
    if (!entry.startAt || !entry.endAt) {
      throw new AppError("VALIDATION_FAILED", 422, "Duration-only entries cannot be edited here.");
    }

    const [oldTimesheet] = await tx
      .select()
      .from(timesheets)
      .where(
        and(
          eq(timesheets.id, entry.timesheetId),
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.userId, ctx.userId)
        )
      )
      .limit(1);
    if (!oldTimesheet) {
      throw new AppError("NOT_FOUND", 404, "Timesheet not found.");
    }
    if (oldTimesheet.status !== "open" && oldTimesheet.status !== "rejected") {
      throw new AppError("TIMESHEET_LOCKED", 409, "This week's timesheet is read-only.");
    }

    const changes = input.changes;
    const previousOverlaps = await getOverlappingEntries(
      tx,
      ctx.userId,
      entry.startAt,
      entry.endAt,
      entry.id
    );
    const merged: TimedEntryInput = {
      projectId: changes.projectId ?? entry.projectId,
      taskId: changes.taskId === undefined ? entry.taskId : changes.taskId,
      description: changes.description ?? entry.description,
      billable: changes.billable ?? entry.billable,
      startAt: changes.startAt ?? entry.startAt.toISOString(),
      endAt: changes.endAt ?? entry.endAt.toISOString(),
      timeZone: changes.timeZone ?? entry.timeZone,
    };
    const validated = await validateManualInput(tx, ctx, merged, entry.id, {
      projectId: entry.projectId,
      taskId: entry.taskId,
    });
    const { timesheet: newTimesheet } = await ensureTimesheet(
      tx,
      ctx.workspaceId,
      ctx.userId,
      validated.localDate
    );
    if (newTimesheet.status !== "open" && newTimesheet.status !== "rejected") {
      throw new AppError("TIMESHEET_LOCKED", 409, "The destination week's timesheet is read-only.");
    }

    const overlaps = await getOverlappingEntries(
      tx,
      ctx.userId,
      validated.startAt,
      validated.endAt,
      entry.id
    );
    if (overlaps.length > 0 && validated.workspace.overlapPolicy === "reject") {
      throw new AppError("OVERLAP", 409, "This entry overlaps another time entry.", {
        conflictingEntryIds: overlaps.map((candidate) => candidate.id),
      });
    }

    const [updated] = await tx
      .update(timeEntries)
      .set({
        projectId: merged.projectId,
        taskId: merged.taskId,
        timesheetId: newTimesheet.id,
        description: merged.description,
        billable: merged.billable,
        startAt: validated.startAt,
        endAt: validated.endAt,
        durationSeconds: validated.durationSeconds,
        localDate: validated.localDate,
        timeZone: merged.timeZone,
        hasOverlap: overlaps.length > 0,
        overlapAckNote: null,
        needsReview: false,
        version: entry.version + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(timeEntries.id, entry.id),
          eq(timeEntries.version, input.expectedVersion),
          isNull(timeEntries.deletedAt)
        )
      )
      .returning();

    if (!updated) {
      throw new AppError("VERSION_CONFLICT", 409, "The entry changed on another device.");
    }

    if (overlaps.length > 0) {
      await tx
        .update(timeEntries)
        .set({
          hasOverlap: true,
          version: sql`${timeEntries.version} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(timeEntries.userId, ctx.userId),
            isNull(timeEntries.deletedAt),
            inArray(
              timeEntries.id,
              overlaps.map((candidate) => candidate.id)
            )
          )
        );
    }
    await refreshOverlapFlags(tx, ctx.userId, [
      ...previousOverlaps.map((candidate) => candidate.id),
      ...overlaps.map((candidate) => candidate.id),
    ]);
    return { entry: updated, warning: overlaps.length > 0 ? "OVERLAP" as const : undefined };
  });
}

export async function softDeleteEntry(ctx: WorkspaceContext, rawInput: unknown) {
  const input = parseInput(softDeleteEntrySchema, rawInput);
  return db.transaction(async (tx) => {
    await lockUser(tx, ctx.userId);
    const [entry] = await tx
      .select()
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.id, input.entryId),
          eq(timeEntries.workspaceId, ctx.workspaceId),
          eq(timeEntries.userId, ctx.userId),
          isNull(timeEntries.deletedAt)
        )
      )
      .for("update")
      .limit(1);

    if (!entry) {
      throw new AppError("NOT_FOUND", 404, "Time entry not found.");
    }
    if (entry.version !== input.expectedVersion) {
      throw new AppError("VERSION_CONFLICT", 409, "The entry changed on another device.", {
        current: entry,
      });
    }

    const [timesheet] = await tx
      .select({ status: timesheets.status })
      .from(timesheets)
      .where(
        and(
          eq(timesheets.id, entry.timesheetId),
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.userId, ctx.userId)
        )
      )
      .limit(1);
    if (!timesheet) {
      throw new AppError("NOT_FOUND", 404, "Timesheet not found.");
    }
    if (timesheet.status !== "open" && timesheet.status !== "rejected") {
      throw new AppError("TIMESHEET_LOCKED", 409, "This week's timesheet is read-only.");
    }

    const overlaps =
      entry.startAt && entry.endAt
        ? await getOverlappingEntries(tx, ctx.userId, entry.startAt, entry.endAt, entry.id)
        : [];
    const [deleted] = await tx
      .update(timeEntries)
      .set({
        deletedAt: new Date(),
        version: entry.version + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(timeEntries.id, entry.id),
          eq(timeEntries.version, input.expectedVersion),
          isNull(timeEntries.deletedAt)
        )
      )
      .returning({ id: timeEntries.id });

    if (!deleted) {
      throw new AppError("VERSION_CONFLICT", 409, "The entry changed on another device.");
    }
    await refreshOverlapFlags(
      tx,
      ctx.userId,
      overlaps.map((candidate) => candidate.id)
    );
    return { deleted: true as const };
  });
}

export async function acknowledgeEntryOverlap(ctx: WorkspaceContext, rawInput: unknown) {
  const input = parseInput(acknowledgeOverlapSchema, rawInput);
  return db.transaction(async (tx) => {
    await lockUser(tx, ctx.userId);
    const [entry] = await tx
      .select()
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.id, input.entryId),
          eq(timeEntries.workspaceId, ctx.workspaceId),
          eq(timeEntries.userId, ctx.userId),
          isNull(timeEntries.deletedAt)
        )
      )
      .for("update")
      .limit(1);

    if (!entry) {
      throw new AppError("NOT_FOUND", 404, "Time entry not found.");
    }
    if (entry.version !== input.expectedVersion) {
      throw new AppError("VERSION_CONFLICT", 409, "The entry changed on another device.", {
        current: entry,
      });
    }
    if (!entry.hasOverlap) {
      throw new AppError("INVALID_STATE_TRANSITION", 409, "This entry has no overlap to acknowledge.");
    }

    const [timesheet] = await tx
      .select({ status: timesheets.status })
      .from(timesheets)
      .where(
        and(
          eq(timesheets.id, entry.timesheetId),
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.userId, ctx.userId)
        )
      )
      .limit(1);
    if (!timesheet) {
      throw new AppError("NOT_FOUND", 404, "Timesheet not found.");
    }
    if (timesheet.status !== "open" && timesheet.status !== "rejected") {
      throw new AppError("TIMESHEET_LOCKED", 409, "This week's timesheet is read-only.");
    }

    const [updated] = await tx
      .update(timeEntries)
      .set({
        overlapAckNote: input.note,
        version: entry.version + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(timeEntries.id, entry.id),
          eq(timeEntries.version, input.expectedVersion),
          isNull(timeEntries.deletedAt)
        )
      )
      .returning();

    if (!updated) {
      throw new AppError("VERSION_CONFLICT", 409, "The entry changed on another device.");
    }
    return { entry: updated };
  });
}
