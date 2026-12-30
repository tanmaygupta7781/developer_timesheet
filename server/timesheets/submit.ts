import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activeTimers,
  approvalEvents,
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
  calendarDateSchema,
  submitTimesheetSchema,
  withdrawTimesheetSchema,
} from "@/lib/schemas";
import {
  getLocalDateForTimeZone,
  getWeekDates,
  getWeekStartForDate,
  isWeekend,
} from "@/lib/time";
import type { WorkspaceContext } from "@/server/auth";
import { AppError } from "@/server/shared/errors";
import { parseInput } from "@/server/shared/validation";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function lockUser(tx: Transaction, userId: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
}

async function assertWeekStart(tx: Transaction, workspaceId: string, weekStart: string) {
  const [workspace] = await tx
    .select({
      weekStart: workspaces.weekStart,
      approvalsRequired: workspaces.approvalsRequired,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  if (!workspace) {
    throw new AppError("NOT_FOUND", 404, "Workspace not found.");
  }
  const date = new Date(`${weekStart}T00:00:00.000Z`);
  if ((date.getUTCDay() || 7) !== workspace.weekStart) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "weekStart must be the first day of a workspace week."
    );
  }
  return workspace;
}

async function ensureTimesheet(
  tx: Transaction,
  ctx: WorkspaceContext,
  weekStart: string
) {
  await tx
    .insert(timesheets)
    .values({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      weekStart,
    })
    .onConflictDoNothing({
      target: [timesheets.workspaceId, timesheets.userId, timesheets.weekStart],
    });

  const [timesheet] = await tx
    .select()
    .from(timesheets)
    .where(
      and(
        eq(timesheets.workspaceId, ctx.workspaceId),
        eq(timesheets.userId, ctx.userId),
        eq(timesheets.weekStart, weekStart)
      )
    )
    .limit(1);

  if (!timesheet) {
    throw new AppError("INTERNAL", 500, "Could not load the requested timesheet.");
  }
  return timesheet;
}

export async function getWeekTimesheet(
  ctx: WorkspaceContext,
  rawWeekStart: unknown
) {
  const weekStart = parseInput(calendarDateSchema, rawWeekStart);
  const { timesheet } = await db.transaction(async (tx) => {
    await assertWeekStart(tx, ctx.workspaceId, weekStart);
    await ensureTimesheet(tx, ctx, weekStart);
    const [timesheet] = await tx
      .select()
      .from(timesheets)
      .where(
        and(
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.userId, ctx.userId),
          eq(timesheets.weekStart, weekStart)
        )
      )
      .limit(1);
    return { timesheet };
  });
  if (!timesheet) {
    throw new AppError("INTERNAL", 500, "Could not load the requested timesheet.");
  }

  const dates = getWeekDates(weekStart);
  const firstDate = dates[0].date;
  const lastDate = dates[6].date;
  const [entryRows, history, holidayRows, overrideRows] = await Promise.all([
    db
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
          eq(timeEntries.timesheetId, timesheet.id),
          eq(timeEntries.workspaceId, ctx.workspaceId),
          eq(timeEntries.userId, ctx.userId),
          isNull(timeEntries.deletedAt)
        )
      )
      .orderBy(asc(timeEntries.localDate), asc(timeEntries.startAt)),
    db
      .select({
        id: approvalEvents.id,
        action: approvalEvents.action,
        fromStatus: approvalEvents.fromStatus,
        toStatus: approvalEvents.toStatus,
        actorName: users.name,
        comment: approvalEvents.comment,
        totalSeconds: approvalEvents.totalSeconds,
        createdAt: approvalEvents.createdAt,
      })
      .from(approvalEvents)
      .innerJoin(users, eq(users.id, approvalEvents.actorUserId))
      .where(
        and(
          eq(approvalEvents.workspaceId, ctx.workspaceId),
          eq(approvalEvents.timesheetId, timesheet.id)
        )
      )
      .orderBy(asc(approvalEvents.createdAt)),
    db
      .select({
        holidayDate: holidays.holidayDate,
        name: holidays.name,
      })
      .from(holidays)
      .where(
        and(
          eq(holidays.workspaceId, ctx.workspaceId),
          sql`${holidays.holidayDate} BETWEEN ${firstDate} AND ${lastDate}`
        )
      ),
    db
      .select({ overrideDate: dayEntryOverrides.overrideDate })
      .from(dayEntryOverrides)
      .where(
        and(
          eq(dayEntryOverrides.workspaceId, ctx.workspaceId),
          eq(dayEntryOverrides.userId, ctx.userId),
          sql`${dayEntryOverrides.overrideDate} BETWEEN ${firstDate} AND ${lastDate}`
        )
      ),
  ]);

  const holidaysByDate = new Map(holidayRows.map((holiday) => [holiday.holidayDate, holiday.name]));
  const overrideDates = new Set(overrideRows.map((row) => row.overrideDate));
  const totalsByDate = Object.fromEntries(dates.map(({ date }) => [date, 0])) as Record<
    string,
    number
  >;
  const summaryByKey = new Map<
    string,
    {
      projectId: string;
      projectName: string;
      taskId: string | null;
      taskName: string | null;
      secondsByDate: Record<string, number>;
      rowTotalSeconds: number;
    }
  >();

  for (const entry of entryRows) {
    totalsByDate[entry.localDate] = (totalsByDate[entry.localDate] ?? 0) + entry.durationSeconds;
    const key = `${entry.projectId}:${entry.taskId ?? ""}`;
    let row = summaryByKey.get(key);
    if (!row) {
      row = {
        projectId: entry.projectId,
        projectName: entry.projectName,
        taskId: entry.taskId,
        taskName: entry.taskName,
        secondsByDate: Object.fromEntries(dates.map(({ date }) => [date, 0])),
        rowTotalSeconds: 0,
      };
      summaryByKey.set(key, row);
    }
    row.secondsByDate[entry.localDate] =
      (row.secondsByDate[entry.localDate] ?? 0) + entry.durationSeconds;
    row.rowTotalSeconds += entry.durationSeconds;
  }

  const totalSeconds = entryRows.reduce((sum, entry) => sum + entry.durationSeconds, 0);
  const billableSeconds = entryRows.reduce(
    (sum, entry) => sum + (entry.billable ? entry.durationSeconds : 0),
    0
  );

  return {
    timesheet,
    days: dates.map(({ date, label }) => {
      const holidayName = holidaysByDate.get(date) ?? null;
      const restricted = isWeekend(date) || holidayName !== null;
      return {
        localDate: date,
        label,
        isWeekend: isWeekend(date),
        holidayName,
        isUnlocked: !restricted || overrideDates.has(date),
        totalSeconds: totalsByDate[date],
      };
    }),
    summary: [...summaryByKey.values()],
    entries: entryRows,
    totals: {
      secondsByDate: totalsByDate,
      totalSeconds,
      billableSeconds,
    },
    approvalHistory: history,
  };
}

export async function submitTimesheet(ctx: WorkspaceContext, rawInput: unknown) {
  const input = parseInput(submitTimesheetSchema, rawInput);
  return db.transaction(async (tx) => {
    await lockUser(tx, ctx.userId);
    const [timesheet] = await tx
      .select()
      .from(timesheets)
      .where(
        and(
          eq(timesheets.id, input.timesheetId),
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.userId, ctx.userId)
        )
      )
      .for("update")
      .limit(1);

    if (!timesheet) {
      throw new AppError("NOT_FOUND", 404, "Timesheet not found.");
    }
    if (input.weekStart && timesheet.weekStart !== input.weekStart) {
      throw new AppError("NOT_FOUND", 404, "Timesheet not found for this week.");
    }
    if (
      (timesheet.status === "submitted" || timesheet.status === "approved") &&
      timesheet.version === input.expectedVersion + 1
    ) {
      return { timesheet };
    }
    if (timesheet.version !== input.expectedVersion) {
      throw new AppError("VERSION_CONFLICT", 409, "The timesheet changed on another device.", {
        current: timesheet,
      });
    }
    if (timesheet.status !== "open" && timesheet.status !== "rejected") {
      throw new AppError(
        "INVALID_STATE_TRANSITION",
        409,
        `A ${timesheet.status} timesheet cannot be submitted.`
      );
    }

    const [entryRows, workspaceRows, timerRows] = await Promise.all([
      tx
        .select({
          durationSeconds: timeEntries.durationSeconds,
          billable: timeEntries.billable,
          hasOverlap: timeEntries.hasOverlap,
          overlapAckNote: timeEntries.overlapAckNote,
          needsReview: timeEntries.needsReview,
          localDate: timeEntries.localDate,
        })
        .from(timeEntries)
        .where(
          and(
            eq(timeEntries.timesheetId, timesheet.id),
            eq(timeEntries.workspaceId, ctx.workspaceId),
            eq(timeEntries.userId, ctx.userId),
            isNull(timeEntries.deletedAt)
          )
        ),
      tx
        .select({
          weekStart: workspaces.weekStart,
          approvalsRequired: workspaces.approvalsRequired,
        })
        .from(workspaces)
        .where(eq(workspaces.id, ctx.workspaceId))
        .limit(1),
      tx
        .select()
        .from(activeTimers)
        .where(
          and(
            eq(activeTimers.userId, ctx.userId),
            eq(activeTimers.workspaceId, ctx.workspaceId)
          )
        )
        .limit(1),
    ]);
    const workspace = workspaceRows[0];
    const timer = timerRows[0];
    if (!workspace) {
      throw new AppError("NOT_FOUND", 404, "Workspace not found.");
    }

    const totalSeconds = entryRows.reduce((sum, entry) => sum + entry.durationSeconds, 0);
    const billableSeconds = entryRows.reduce(
      (sum, entry) => sum + (entry.billable ? entry.durationSeconds : 0),
      0
    );
    if (totalSeconds === 0 && !input.confirmEmpty) {
      throw new AppError(
        "SUBMIT_BLOCKED",
        409,
        "Confirm that you want to submit an empty timesheet."
      );
    }
    const blockers: string[] = [];
    if (entryRows.some((entry) => entry.hasOverlap && !entry.overlapAckNote)) {
      blockers.push("unresolved overlap");
    }
    if (entryRows.some((entry) => entry.needsReview)) {
      blockers.push("entry needs review");
    }
    if (timer) {
      const timerLocalDate = getLocalDateForTimeZone(timer.startedAt, timer.timeZone);
      if (getWeekStartForDate(timerLocalDate, workspace.weekStart) === timesheet.weekStart) {
        blockers.push("running timer");
      }
    }
    if (blockers.length > 0) {
      throw new AppError(
        "SUBMIT_BLOCKED",
        409,
        "Resolve the following before submitting: " + blockers.join(", "),
        { blockers }
      );
    }

    const now = new Date();
    const toStatus = workspace.approvalsRequired ? "submitted" : "approved";
    const [updated] = await tx
      .update(timesheets)
      .set({
        status: toStatus,
        submittedAt: now,
        decidedAt: workspace.approvalsRequired ? null : now,
        decidedBy: workspace.approvalsRequired ? null : ctx.userId,
        decisionComment: null,
        version: timesheet.version + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(timesheets.id, timesheet.id),
          eq(timesheets.version, input.expectedVersion)
        )
      )
      .returning();

    if (!updated) {
      throw new AppError("VERSION_CONFLICT", 409, "The timesheet changed on another device.");
    }
    await tx.insert(approvalEvents).values({
      workspaceId: ctx.workspaceId,
      timesheetId: timesheet.id,
      action: workspace.approvalsRequired ? "submit" : "auto_approve",
      fromStatus: timesheet.status,
      toStatus,
      actorUserId: ctx.userId,
      totalSeconds,
      billableSeconds,
    });
    return { timesheet: updated };
  });
}

export async function withdrawTimesheet(ctx: WorkspaceContext, rawInput: unknown) {
  const input = parseInput(withdrawTimesheetSchema, rawInput);
  return db.transaction(async (tx) => {
    await lockUser(tx, ctx.userId);
    const [timesheet] = await tx
      .select()
      .from(timesheets)
      .where(
        and(
          eq(timesheets.id, input.timesheetId),
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.userId, ctx.userId)
        )
      )
      .for("update")
      .limit(1);

    if (!timesheet) {
      throw new AppError("NOT_FOUND", 404, "Timesheet not found.");
    }
    if (input.weekStart && timesheet.weekStart !== input.weekStart) {
      throw new AppError("NOT_FOUND", 404, "Timesheet not found for this week.");
    }
    if (timesheet.version !== input.expectedVersion) {
      throw new AppError("VERSION_CONFLICT", 409, "The timesheet changed on another device.", {
        current: timesheet,
      });
    }
    if (timesheet.status !== "submitted") {
      throw new AppError(
        "INVALID_STATE_TRANSITION",
        409,
        "Only a submitted timesheet can be withdrawn."
      );
    }

    const entryRows = await tx
      .select({
        durationSeconds: timeEntries.durationSeconds,
        billable: timeEntries.billable,
      })
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.timesheetId, timesheet.id),
          eq(timeEntries.workspaceId, ctx.workspaceId),
          eq(timeEntries.userId, ctx.userId),
          isNull(timeEntries.deletedAt)
        )
      );
    const totalSeconds = entryRows.reduce((sum, entry) => sum + entry.durationSeconds, 0);
    const billableSeconds = entryRows.reduce(
      (sum, entry) => sum + (entry.billable ? entry.durationSeconds : 0),
      0
    );
    const [updated] = await tx
      .update(timesheets)
      .set({
        status: "open",
        submittedAt: null,
        version: timesheet.version + 1,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(timesheets.id, timesheet.id),
          eq(timesheets.version, input.expectedVersion),
          eq(timesheets.status, "submitted")
        )
      )
      .returning();

    if (!updated) {
      throw new AppError("VERSION_CONFLICT", 409, "The timesheet changed on another device.");
    }
    await tx.insert(approvalEvents).values({
      workspaceId: ctx.workspaceId,
      timesheetId: timesheet.id,
      action: "withdraw",
      fromStatus: "submitted",
      toStatus: "open",
      actorUserId: ctx.userId,
      totalSeconds,
      billableSeconds,
    });
    return { timesheet: updated };
  });
}
