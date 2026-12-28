import "server-only";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activeTimers,
  approvalEvents,
  memberships,
  projects,
  tasks,
  timeEntries,
  timesheets,
  users,
} from "@/db/schema";
import { canApproveTimesheets } from "@/lib/permissions";
import { isWeekend } from "@/lib/time";
import type { WorkspaceContext } from "@/server/auth";
import { AppError } from "@/server/shared/errors";
import {
  addDaysIso,
  type ActiveTimerBannerData,
  type ApprovalQueueRow,
  type ApprovalsOverview,
  type ReviewApprovalEvent,
  type ReviewEntryItem,
  type ReviewSummaryRow,
  type TimesheetReviewDetail,
} from "@/components/approvals/types";

function assertApprover(ctx: WorkspaceContext): { isAdmin: boolean; isManager: boolean } {
  if (!canApproveTimesheets(ctx.roles)) {
    throw new AppError(
      "FORBIDDEN",
      403,
      "Only managers and admins can access approvals."
    );
  }
  return {
    isAdmin: ctx.roles.includes("admin"),
    isManager: ctx.roles.includes("manager"),
  };
}

async function countActiveAdmins(
  executor: Pick<typeof db, "select">,
  workspaceId: string
): Promise<number> {
  const [res] = await executor
    .select({ value: count() })
    .from(memberships)
    .where(
      and(
        eq(memberships.workspaceId, workspaceId),
        eq(memberships.status, "active"),
        sql`'admin' = ANY(${memberships.roles})`
      )
    );
  return res?.value ?? 0;
}

function getLocalDateInTimeZone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function getMondayOfIsoDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1));
  const day = dt.getUTCDay(); // 0 = Sun ... 6 = Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

/**
 * Load all three Approvals queue tabs (Pending / Approved / Rejected) and counts.
 * Managers see only direct reports; admins see everyone in the workspace.
 */
export async function getApprovalsOverview(
  ctx: WorkspaceContext
): Promise<ApprovalsOverview> {
  const { isAdmin } = assertApprover(ctx);

  const whereConditions = [
    eq(timesheets.workspaceId, ctx.workspaceId),
    inArray(timesheets.status, ["submitted", "approved", "rejected"]),
  ];

  if (!isAdmin) {
    whereConditions.push(eq(memberships.approverMembershipId, ctx.membershipId));
    whereConditions.push(eq(memberships.status, "active"));
  }

  const rows = await db
    .select({
      timesheetId: timesheets.id,
      userId: timesheets.userId,
      memberName: users.name,
      memberEmail: users.email,
      weekStart: timesheets.weekStart,
      status: timesheets.status,
      submittedAt: timesheets.submittedAt,
      decidedAt: timesheets.decidedAt,
      decidedBy: timesheets.decidedBy,
      decisionComment: timesheets.decisionComment,
      selfApproved: timesheets.selfApproved,
      version: timesheets.version,
    })
    .from(timesheets)
    .innerJoin(users, eq(users.id, timesheets.userId))
    .innerJoin(
      memberships,
      and(
        eq(memberships.workspaceId, timesheets.workspaceId),
        eq(memberships.userId, timesheets.userId)
      )
    )
    .where(and(...whereConditions))
    .orderBy(desc(timesheets.weekStart), desc(timesheets.submittedAt), asc(users.name));

  const timesheetIds = rows.map((r) => r.timesheetId);
  const deciderIds = Array.from(
    new Set(rows.map((r) => r.decidedBy).filter((id): id is string => Boolean(id)))
  );

  const totalsByTimesheet = new Map<string, { total: number; billable: number }>();
  if (timesheetIds.length > 0) {
    const totals = await db
      .select({
        timesheetId: timeEntries.timesheetId,
        totalSeconds: sql<number>`COALESCE(SUM(${timeEntries.durationSeconds}), 0)::int`,
        billableSeconds: sql<number>`COALESCE(SUM(CASE WHEN ${timeEntries.billable} THEN ${timeEntries.durationSeconds} ELSE 0 END), 0)::int`,
      })
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.workspaceId, ctx.workspaceId),
          inArray(timeEntries.timesheetId, timesheetIds),
          isNull(timeEntries.deletedAt)
        )
      )
      .groupBy(timeEntries.timesheetId);

    for (const t of totals) {
      totalsByTimesheet.set(t.timesheetId, {
        total: Number(t.totalSeconds) || 0,
        billable: Number(t.billableSeconds) || 0,
      });
    }
  }

  const deciderNames = new Map<string, string>();
  if (deciderIds.length > 0) {
    const deciders = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, deciderIds));
    for (const d of deciders) {
      deciderNames.set(d.id, d.name);
    }
  }

  const pending: ApprovalQueueRow[] = [];
  const approved: ApprovalQueueRow[] = [];
  const rejected: ApprovalQueueRow[] = [];

  for (const r of rows) {
    const totals = totalsByTimesheet.get(r.timesheetId) ?? { total: 0, billable: 0 };
    const canReopen =
      r.status === "approved" && (isAdmin || r.decidedBy === ctx.userId);

    const item: ApprovalQueueRow = {
      timesheetId: r.timesheetId,
      userId: r.userId,
      memberName: r.memberName,
      memberEmail: r.memberEmail,
      weekStart: r.weekStart,
      status: r.status,
      totalSeconds: totals.total,
      billableSeconds: totals.billable,
      submittedAt: r.submittedAt ? r.submittedAt.toISOString() : null,
      decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
      decidedByName: r.decidedBy ? (deciderNames.get(r.decidedBy) ?? null) : null,
      decisionComment: r.decisionComment,
      selfApproved: r.selfApproved,
      version: r.version,
      isSelfTimesheet: r.userId === ctx.userId,
      canReopen,
    };

    if (r.status === "submitted") {
      pending.push(item);
    } else if (r.status === "approved") {
      approved.push(item);
    } else if (r.status === "rejected") {
      rejected.push(item);
    }
  }

  return {
    counts: {
      pending: pending.length,
      approved: approved.length,
      rejected: rejected.length,
    },
    pending,
    approved,
    rejected,
  };
}

/**
 * Load full review modal data for a single timesheet.
 * Returns 404 when the timesheet does not exist or is outside the caller's scope.
 */
export async function getTimesheetReviewDetail(
  ctx: WorkspaceContext,
  timesheetId: string
): Promise<TimesheetReviewDetail> {
  const { isAdmin } = assertApprover(ctx);

  const [ts] = await db
    .select({
      id: timesheets.id,
      userId: timesheets.userId,
      memberName: users.name,
      memberEmail: users.email,
      approverMembershipId: memberships.approverMembershipId,
      membershipStatus: memberships.status,
      weekStart: timesheets.weekStart,
      status: timesheets.status,
      submittedAt: timesheets.submittedAt,
      decidedAt: timesheets.decidedAt,
      decidedBy: timesheets.decidedBy,
      decisionComment: timesheets.decisionComment,
      selfApproved: timesheets.selfApproved,
      version: timesheets.version,
    })
    .from(timesheets)
    .innerJoin(users, eq(users.id, timesheets.userId))
    .innerJoin(
      memberships,
      and(
        eq(memberships.workspaceId, timesheets.workspaceId),
        eq(memberships.userId, timesheets.userId)
      )
    )
    .where(
      and(
        eq(timesheets.workspaceId, ctx.workspaceId),
        eq(timesheets.id, timesheetId)
      )
    )
    .limit(1);

  if (!ts) {
    throw new AppError("NOT_FOUND", 404, "Timesheet not found.");
  }

  if (
    !isAdmin &&
    (ts.approverMembershipId !== ctx.membershipId || ts.membershipStatus !== "active")
  ) {
    throw new AppError("NOT_FOUND", 404, "Timesheet not found.");
  }

  let decidedByName: string | null = null;
  if (ts.decidedBy) {
    const [decider] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, ts.decidedBy))
      .limit(1);
    decidedByName = decider?.name ?? null;
  }

  const [rawEntries, rawEvents, activeAdminCount] = await Promise.all([
    db
      .select({
        id: timeEntries.id,
        localDate: timeEntries.localDate,
        startAt: timeEntries.startAt,
        endAt: timeEntries.endAt,
        durationSeconds: timeEntries.durationSeconds,
        description: timeEntries.description,
        billable: timeEntries.billable,
        source: timeEntries.source,
        hasOverlap: timeEntries.hasOverlap,
        overlapAckNote: timeEntries.overlapAckNote,
        needsReview: timeEntries.needsReview,
        timeZone: timeEntries.timeZone,
        projectId: projects.id,
        projectName: projects.name,
        projectColor: projects.color,
        taskId: tasks.id,
        taskName: tasks.name,
      })
      .from(timeEntries)
      .innerJoin(projects, eq(projects.id, timeEntries.projectId))
      .leftJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .where(
        and(
          eq(timeEntries.workspaceId, ctx.workspaceId),
          eq(timeEntries.timesheetId, ts.id),
          isNull(timeEntries.deletedAt)
        )
      )
      .orderBy(asc(timeEntries.localDate), asc(timeEntries.startAt), asc(timeEntries.createdAt)),
    db
      .select({
        id: approvalEvents.id,
        action: approvalEvents.action,
        fromStatus: approvalEvents.fromStatus,
        toStatus: approvalEvents.toStatus,
        actorName: users.name,
        comment: approvalEvents.comment,
        totalSeconds: approvalEvents.totalSeconds,
        billableSeconds: approvalEvents.billableSeconds,
        createdAt: approvalEvents.createdAt,
      })
      .from(approvalEvents)
      .innerJoin(users, eq(users.id, approvalEvents.actorUserId))
      .where(
        and(
          eq(approvalEvents.workspaceId, ctx.workspaceId),
          eq(approvalEvents.timesheetId, ts.id)
        )
      )
      .orderBy(desc(approvalEvents.createdAt)),
    countActiveAdmins(db, ctx.workspaceId),
  ]);

  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysIso(ts.weekStart, i));
  const dateIndexMap = new Map<string, number>(weekDates.map((d, idx) => [d, idx]));
  const dayTotals: [number, number, number, number, number, number, number] = [
    0, 0, 0, 0, 0, 0, 0,
  ];
  const summaryMap = new Map<string, ReviewSummaryRow>();
  const entriesByDateMap = new Map<string, ReviewEntryItem[]>();

  let totalSeconds = 0;
  let billableSeconds = 0;

  for (const e of rawEntries) {
    totalSeconds += e.durationSeconds;
    if (e.billable) billableSeconds += e.durationSeconds;

    const dayIdx = dateIndexMap.get(e.localDate);
    if (dayIdx !== undefined) {
      dayTotals[dayIdx] += e.durationSeconds;
    }

    const summaryKey = `${e.projectId}::${e.taskId ?? "none"}`;
    let row = summaryMap.get(summaryKey);
    if (!row) {
      row = {
        key: summaryKey,
        projectName: e.projectName,
        projectColor: e.projectColor,
        taskName: e.taskName,
        daySeconds: [0, 0, 0, 0, 0, 0, 0],
        totalSeconds: 0,
        billableSeconds: 0,
      };
      summaryMap.set(summaryKey, row);
    }
    if (dayIdx !== undefined) {
      row.daySeconds[dayIdx] += e.durationSeconds;
    }
    row.totalSeconds += e.durationSeconds;
    if (e.billable) row.billableSeconds += e.durationSeconds;

    const entryItem: ReviewEntryItem = {
      id: e.id,
      localDate: e.localDate,
      startAt: e.startAt ? e.startAt.toISOString() : null,
      endAt: e.endAt ? e.endAt.toISOString() : null,
      durationSeconds: e.durationSeconds,
      projectName: e.projectName,
      projectColor: e.projectColor,
      taskName: e.taskName,
      description: e.description,
      billable: e.billable,
      source: e.source,
      hasOverlap: e.hasOverlap,
      overlapAckNote: e.overlapAckNote,
      needsReview: e.needsReview,
      timeZone: e.timeZone,
    };

    const existingList = entriesByDateMap.get(e.localDate);
    if (existingList) {
      existingList.push(entryItem);
    } else {
      entriesByDateMap.set(e.localDate, [entryItem]);
    }
  }

  const summaryRows = Array.from(summaryMap.values()).sort((a, b) => {
    const p = a.projectName.localeCompare(b.projectName);
    if (p !== 0) return p;
    return (a.taskName ?? "").localeCompare(b.taskName ?? "");
  });

  const entriesByDate = Array.from(entriesByDateMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([localDate, entries]) => ({
      localDate,
      totalSeconds: entries.reduce((sum, item) => sum + item.durationSeconds, 0),
      entries,
    }));

  const events: ReviewApprovalEvent[] = rawEvents.map((ev) => ({
    id: ev.id,
    action: ev.action,
    fromStatus: ev.fromStatus,
    toStatus: ev.toStatus,
    actorName: ev.actorName,
    comment: ev.comment,
    totalSeconds: ev.totalSeconds,
    billableSeconds: ev.billableSeconds,
    createdAt: ev.createdAt.toISOString(),
  }));

  const isSelfTimesheet = ts.userId === ctx.userId;
  const isSoleAdmin = isAdmin && activeAdminCount === 1;

  let canDecide = ts.status === "submitted";
  let cannotDecideReason: string | null = null;
  if (ts.status === "submitted" && isSelfTimesheet && !isSoleAdmin) {
    canDecide = false;
    cannotDecideReason =
      "Self-approval is disabled because another active admin is available to review your timesheet.";
  }

  const canReopen = ts.status === "approved" && (isAdmin || ts.decidedBy === ctx.userId);

  return {
    timesheetId: ts.id,
    userId: ts.userId,
    memberName: ts.memberName,
    memberEmail: ts.memberEmail,
    weekStart: ts.weekStart,
    status: ts.status,
    version: ts.version,
    submittedAt: ts.submittedAt ? ts.submittedAt.toISOString() : null,
    decidedAt: ts.decidedAt ? ts.decidedAt.toISOString() : null,
    decidedByName,
    decisionComment: ts.decisionComment,
    selfApproved: ts.selfApproved,
    totalSeconds,
    billableSeconds,
    isSelfTimesheet,
    isSoleAdmin,
    canDecide,
    cannotDecideReason,
    canReopen,
    weekDates,
    summaryRows,
    dayTotals,
    entriesByDate,
    events,
  };
}

/**
 * Approve a submitted timesheet inside a transaction with optimistic version check.
 */
export async function approveTimesheet(
  ctx: WorkspaceContext,
  timesheetId: string,
  expectedVersion: number
): Promise<void> {
  const { isAdmin } = assertApprover(ctx);

  await db.transaction(async (tx) => {
    const [ts] = await tx
      .select({
        id: timesheets.id,
        userId: timesheets.userId,
        status: timesheets.status,
        version: timesheets.version,
        approverMembershipId: memberships.approverMembershipId,
        membershipStatus: memberships.status,
      })
      .from(timesheets)
      .innerJoin(
        memberships,
        and(
          eq(memberships.workspaceId, timesheets.workspaceId),
          eq(memberships.userId, timesheets.userId)
        )
      )
      .where(
        and(
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.id, timesheetId)
        )
      )
      .limit(1);

    if (!ts) {
      throw new AppError("NOT_FOUND", 404, "Timesheet not found.");
    }

    if (
      !isAdmin &&
      (ts.approverMembershipId !== ctx.membershipId || ts.membershipStatus !== "active")
    ) {
      throw new AppError("FORBIDDEN", 403, "You are not assigned to approve this member.");
    }

    if (ts.status !== "submitted") {
      throw new AppError(
        "INVALID_STATE_TRANSITION",
        409,
        "Only submitted timesheets can be approved."
      );
    }

    if (ts.version !== expectedVersion) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This timesheet was updated by someone else. Please refresh and try again."
      );
    }

    const isSelf = ts.userId === ctx.userId;
    let selfApproved = false;
    if (isSelf) {
      const adminCount = await countActiveAdmins(tx, ctx.workspaceId);
      if (!isAdmin || adminCount !== 1) {
        throw new AppError(
          "FORBIDDEN",
          403,
          "You cannot approve your own timesheet while another admin is active."
        );
      }
      selfApproved = true;
    }

    const [totals] = await tx
      .select({
        totalSeconds: sql<number>`COALESCE(SUM(${timeEntries.durationSeconds}), 0)::int`,
        billableSeconds: sql<number>`COALESCE(SUM(CASE WHEN ${timeEntries.billable} THEN ${timeEntries.durationSeconds} ELSE 0 END), 0)::int`,
      })
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.workspaceId, ctx.workspaceId),
          eq(timeEntries.timesheetId, ts.id),
          isNull(timeEntries.deletedAt)
        )
      );

    const now = new Date();
    const updated = await tx
      .update(timesheets)
      .set({
        status: "approved",
        decidedAt: now,
        decidedBy: ctx.userId,
        decisionComment: null,
        selfApproved,
        version: ts.version + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.id, ts.id),
          eq(timesheets.status, "submitted"),
          eq(timesheets.version, expectedVersion)
        )
      )
      .returning({ id: timesheets.id });

    if (updated.length === 0) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This timesheet was updated by someone else. Please refresh and try again."
      );
    }

    await tx.insert(approvalEvents).values({
      workspaceId: ctx.workspaceId,
      timesheetId: ts.id,
      action: "approve",
      fromStatus: "submitted",
      toStatus: "approved",
      actorUserId: ctx.userId,
      comment: selfApproved ? "Self-approved (sole active admin)." : null,
      totalSeconds: Number(totals?.totalSeconds ?? 0),
      billableSeconds: Number(totals?.billableSeconds ?? 0),
    });
  });
}

/**
 * Reject a submitted timesheet with a required comment (5..2000 chars).
 */
export async function rejectTimesheet(
  ctx: WorkspaceContext,
  timesheetId: string,
  expectedVersion: number,
  comment: string
): Promise<void> {
  const { isAdmin } = assertApprover(ctx);
  const trimmed = comment.trim();
  if (trimmed.length < 5 || trimmed.length > 2000) {
    throw new AppError(
      "VALIDATION_FAILED",
      400,
      "Please enter a rejection reason between 5 and 2000 characters."
    );
  }

  await db.transaction(async (tx) => {
    const [ts] = await tx
      .select({
        id: timesheets.id,
        userId: timesheets.userId,
        status: timesheets.status,
        version: timesheets.version,
        approverMembershipId: memberships.approverMembershipId,
        membershipStatus: memberships.status,
      })
      .from(timesheets)
      .innerJoin(
        memberships,
        and(
          eq(memberships.workspaceId, timesheets.workspaceId),
          eq(memberships.userId, timesheets.userId)
        )
      )
      .where(
        and(
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.id, timesheetId)
        )
      )
      .limit(1);

    if (!ts) {
      throw new AppError("NOT_FOUND", 404, "Timesheet not found.");
    }

    if (
      !isAdmin &&
      (ts.approverMembershipId !== ctx.membershipId || ts.membershipStatus !== "active")
    ) {
      throw new AppError("FORBIDDEN", 403, "You are not assigned to review this member.");
    }

    if (ts.status !== "submitted") {
      throw new AppError(
        "INVALID_STATE_TRANSITION",
        409,
        "Only submitted timesheets can be rejected."
      );
    }

    if (ts.version !== expectedVersion) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This timesheet was updated by someone else. Please refresh and try again."
      );
    }

    if (ts.userId === ctx.userId) {
      const adminCount = await countActiveAdmins(tx, ctx.workspaceId);
      if (!isAdmin || adminCount !== 1) {
        throw new AppError(
          "FORBIDDEN",
          403,
          "You cannot decide your own timesheet while another admin is active."
        );
      }
    }

    const [totals] = await tx
      .select({
        totalSeconds: sql<number>`COALESCE(SUM(${timeEntries.durationSeconds}), 0)::int`,
        billableSeconds: sql<number>`COALESCE(SUM(CASE WHEN ${timeEntries.billable} THEN ${timeEntries.durationSeconds} ELSE 0 END), 0)::int`,
      })
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.workspaceId, ctx.workspaceId),
          eq(timeEntries.timesheetId, ts.id),
          isNull(timeEntries.deletedAt)
        )
      );

    const now = new Date();
    const updated = await tx
      .update(timesheets)
      .set({
        status: "rejected",
        decidedAt: now,
        decidedBy: ctx.userId,
        decisionComment: trimmed,
        selfApproved: false,
        version: ts.version + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.id, ts.id),
          eq(timesheets.status, "submitted"),
          eq(timesheets.version, expectedVersion)
        )
      )
      .returning({ id: timesheets.id });

    if (updated.length === 0) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This timesheet was updated by someone else. Please refresh and try again."
      );
    }

    await tx.insert(approvalEvents).values({
      workspaceId: ctx.workspaceId,
      timesheetId: ts.id,
      action: "reject",
      fromStatus: "submitted",
      toStatus: "rejected",
      actorUserId: ctx.userId,
      comment: trimmed,
      totalSeconds: Number(totals?.totalSeconds ?? 0),
      billableSeconds: Number(totals?.billableSeconds ?? 0),
    });
  });
}

/**
 * Reopen an approved timesheet back to open so the employee can edit and resubmit.
 * Allowed for admins or the manager who originally approved it.
 */
export async function reopenTimesheet(
  ctx: WorkspaceContext,
  timesheetId: string,
  expectedVersion: number,
  reason: string
): Promise<void> {
  const { isAdmin, isManager } = assertApprover(ctx);
  const trimmed = reason.trim();
  if (trimmed.length < 5 || trimmed.length > 2000) {
    throw new AppError(
      "VALIDATION_FAILED",
      400,
      "Please enter a reason between 5 and 2000 characters."
    );
  }

  await db.transaction(async (tx) => {
    const [ts] = await tx
      .select({
        id: timesheets.id,
        status: timesheets.status,
        version: timesheets.version,
        decidedBy: timesheets.decidedBy,
      })
      .from(timesheets)
      .where(
        and(
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.id, timesheetId)
        )
      )
      .limit(1);

    if (!ts) {
      throw new AppError("NOT_FOUND", 404, "Timesheet not found.");
    }

    if (ts.status !== "approved") {
      throw new AppError(
        "INVALID_STATE_TRANSITION",
        409,
        "Only approved timesheets can be reopened."
      );
    }

    if (!isAdmin && !(isManager && ts.decidedBy === ctx.userId)) {
      throw new AppError(
        "FORBIDDEN",
        403,
        "Only an admin or the manager who approved this timesheet can reopen it."
      );
    }

    if (ts.version !== expectedVersion) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This timesheet was updated by someone else. Please refresh and try again."
      );
    }

    const [totals] = await tx
      .select({
        totalSeconds: sql<number>`COALESCE(SUM(${timeEntries.durationSeconds}), 0)::int`,
        billableSeconds: sql<number>`COALESCE(SUM(CASE WHEN ${timeEntries.billable} THEN ${timeEntries.durationSeconds} ELSE 0 END), 0)::int`,
      })
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.workspaceId, ctx.workspaceId),
          eq(timeEntries.timesheetId, ts.id),
          isNull(timeEntries.deletedAt)
        )
      );

    const now = new Date();
    const updated = await tx
      .update(timesheets)
      .set({
        status: "open",
        decidedAt: now,
        decidedBy: ctx.userId,
        decisionComment: trimmed,
        selfApproved: false,
        version: ts.version + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.id, ts.id),
          eq(timesheets.status, "approved"),
          eq(timesheets.version, expectedVersion)
        )
      )
      .returning({ id: timesheets.id });

    if (updated.length === 0) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This timesheet was updated by someone else. Please refresh and try again."
      );
    }

    await tx.insert(approvalEvents).values({
      workspaceId: ctx.workspaceId,
      timesheetId: ts.id,
      action: "reopen",
      fromStatus: "approved",
      toStatus: "open",
      actorUserId: ctx.userId,
      comment: trimmed,
      totalSeconds: Number(totals?.totalSeconds ?? 0),
      billableSeconds: Number(totals?.billableSeconds ?? 0),
    });
  });
}

/**
 * Fetch the signed-in user's currently running timer for the top banner on Approvals.
 */
export async function getActiveTimerBanner(
  ctx: WorkspaceContext
): Promise<ActiveTimerBannerData | null> {
  const [row] = await db
    .select({
      projectName: projects.name,
      taskName: tasks.name,
      description: activeTimers.description,
      startedAt: activeTimers.startedAt,
      version: activeTimers.version,
    })
    .from(activeTimers)
    .innerJoin(projects, eq(projects.id, activeTimers.projectId))
    .leftJoin(tasks, eq(tasks.id, activeTimers.taskId))
    .where(
      and(
        eq(activeTimers.userId, ctx.userId),
        eq(activeTimers.workspaceId, ctx.workspaceId)
      )
    )
    .limit(1);

  if (!row) return null;

  return {
    projectName: row.projectName,
    taskName: row.taskName,
    description: row.description,
    startedAt: row.startedAt.toISOString(),
    serverNow: new Date().toISOString(),
    version: row.version,
  };
}

/**
 * Stop the signed-in user's running timer from the Approvals banner without losing time.
 */
export async function stopActiveTimerFromBanner(
  ctx: WorkspaceContext,
  expectedVersion: number
): Promise<void> {
  await db.transaction(async (tx) => {
    const [timer] = await tx
      .select()
      .from(activeTimers)
      .where(
        and(
          eq(activeTimers.userId, ctx.userId),
          eq(activeTimers.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (!timer) {
      throw new AppError("TIMER_NOT_RUNNING", 404, "No running timer found.");
    }

    if (timer.version !== expectedVersion) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "Your timer was updated in another tab. Please refresh."
      );
    }

    const now = new Date();
    const rawElapsed = Math.floor((now.getTime() - timer.startedAt.getTime()) / 1000);
    const durationSeconds = Math.max(1, Math.min(86400, rawElapsed));
    const endAt = new Date(timer.startedAt.getTime() + durationSeconds * 1000);
    const startLocalDate = getLocalDateInTimeZone(timer.startedAt, timer.timeZone);
    const endLocalDate = getLocalDateInTimeZone(endAt, timer.timeZone);
    const weekStart = getMondayOfIsoDate(startLocalDate);

    await tx
      .insert(timesheets)
      .values({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        weekStart,
        status: "open",
      })
      .onConflictDoNothing({
        target: [timesheets.workspaceId, timesheets.userId, timesheets.weekStart],
      });

    const [ts] = await tx
      .select({ id: timesheets.id, status: timesheets.status })
      .from(timesheets)
      .where(
        and(
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.userId, ctx.userId),
          eq(timesheets.weekStart, weekStart)
        )
      )
      .limit(1);

    if (!ts) {
      throw new AppError("INTERNAL", 500, "Could not resolve timesheet for timer.");
    }

    const needsReview =
      startLocalDate !== endLocalDate ||
      isWeekend(startLocalDate) ||
      rawElapsed >= 86400 ||
      ts.status === "submitted" ||
      ts.status === "approved";

    await tx.insert(timeEntries).values({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      projectId: timer.projectId,
      taskId: timer.taskId,
      timesheetId: ts.id,
      description: timer.description,
      startAt: timer.startedAt,
      endAt,
      durationSeconds,
      localDate: startLocalDate,
      timeZone: timer.timeZone,
      billable: timer.billable,
      source: "timer",
      autoStopped: rawElapsed > 86400,
      needsReview,
      createdBy: ctx.userId,
    });

    await tx
      .delete(activeTimers)
      .where(
        and(
          eq(activeTimers.userId, ctx.userId),
          eq(activeTimers.workspaceId, ctx.workspaceId),
          eq(activeTimers.version, expectedVersion)
        )
      );
  });
}
