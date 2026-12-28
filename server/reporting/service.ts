import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  memberships,
  projects,
  tasks,
  timeEntries,
  timesheets,
  users,
} from "@/db/schema";
import { isoDateSchema } from "@/lib/schemas";
import type { WorkspaceContext } from "@/server/auth";
import {
  getPresetDateRange,
  type ReportBillableFilter,
  type ReportData,
  type ReportDatePreset,
  type ReportDetailedRow,
  type ReportFilterOptions,
  type ReportFilterState,
  type ReportStatusFilter,
  type ReportSummaryRow,
  type ReportViewMode,
} from "@/components/reports/types";

const PAGE_SIZE = 100;
const MAX_RANGE_DAYS = 366;

const uuidSchema = z.string().uuid();

const presetSchema = z.enum([
  "this_month",
  "last_month",
  "this_week",
  "last_week",
  "last_30_days",
  "this_year",
  "custom",
]);

const billableSchema = z.enum(["all", "billable", "non_billable"]);
const statusSchema = z.enum(["all", "open", "submitted", "approved", "rejected"]);
const viewSchema = z.enum(["summary", "detailed"]);

function diffDaysInclusive(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const startMs = Date.UTC(fy, fm - 1, fd);
  const endMs = Date.UTC(ty, tm - 1, td);
  return Math.floor((endMs - startMs) / 86_400_000) + 1;
}

function addDaysUtc(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Safely parse and normalize URL query params into valid report filter state.
 */
export function parseReportFilters(raw: {
  from?: string | null;
  to?: string | null;
  preset?: string | null;
  projectId?: string | null;
  userId?: string | null;
  billable?: string | null;
  status?: string | null;
  view?: string | null;
  page?: string | null;
}): ReportFilterState {
  const parsedPreset = presetSchema.safeParse(raw.preset);
  const defaultRange = getPresetDateRange("this_month");

  let preset: ReportDatePreset = parsedPreset.success
    ? parsedPreset.data
    : "this_month";

  let from = defaultRange.from;
  let to = defaultRange.to;

  if (preset !== "custom") {
    const range = getPresetDateRange(preset);
    from = range.from;
    to = range.to;
  }

  // Honor explicit valid from/to query params (e.g. direct URL or custom range)
  const fromOk = raw.from ? isoDateSchema.safeParse(raw.from) : null;
  const toOk = raw.to ? isoDateSchema.safeParse(raw.to) : null;
  if (fromOk?.success && toOk?.success) {
    from = fromOk.data;
    to = toOk.data;
    if (!parsedPreset.success) {
      preset =
        from === defaultRange.from && to === defaultRange.to
          ? "this_month"
          : "custom";
    }
  }

  // Swap if inverted and clamp max span to 366 days
  if (from > to) {
    [from, to] = [to, from];
  }
  if (diffDaysInclusive(from, to) > MAX_RANGE_DAYS) {
    to = addDaysUtc(from, MAX_RANGE_DAYS - 1);
  }

  const projectId =
    raw.projectId && uuidSchema.safeParse(raw.projectId).success
      ? raw.projectId
      : "";
  const userId =
    raw.userId && uuidSchema.safeParse(raw.userId).success ? raw.userId : "";

  const billableParsed = billableSchema.safeParse(raw.billable);
  const billable: ReportBillableFilter = billableParsed.success
    ? billableParsed.data
    : "all";

  const statusParsed = statusSchema.safeParse(raw.status);
  const status: ReportStatusFilter = statusParsed.success
    ? statusParsed.data
    : "all";

  const viewParsed = viewSchema.safeParse(raw.view);
  const view: ReportViewMode = viewParsed.success ? viewParsed.data : "summary";

  const pageNum = Number.parseInt(raw.page ?? "1", 10);
  const page = Number.isFinite(pageNum) && pageNum >= 1 ? pageNum : 1;

  return {
    from,
    to,
    preset,
    projectId,
    userId,
    billable,
    status,
    view,
    page,
  };
}

/**
 * Determine which userIds the caller is allowed to see in SQL.
 * Returns null for admins (unrestricted within workspace).
 */
async function resolvePermittedUserIds(
  ctx: WorkspaceContext
): Promise<string[] | null> {
  if (ctx.roles.includes("admin")) {
    return null;
  }

  if (ctx.roles.includes("manager")) {
    const directReports = await db
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(
        and(
          eq(memberships.workspaceId, ctx.workspaceId),
          eq(memberships.approverMembershipId, ctx.membershipId),
          eq(memberships.status, "active")
        )
      );
    const ids = new Set<string>([ctx.userId]);
    for (const r of directReports) {
      ids.add(r.userId);
    }
    return Array.from(ids);
  }

  return [ctx.userId];
}

/**
 * Build shared SQL WHERE conditions enforced identically across Summary, Detailed,
 * KPI Totals, and CSV Export so every number always matches.
 */
function buildWhereConditions(
  ctx: WorkspaceContext,
  filters: ReportFilterState,
  permittedUserIds: string[] | null
): SQL[] {
  const conditions: SQL[] = [
    eq(timeEntries.workspaceId, ctx.workspaceId),
    isNull(timeEntries.deletedAt),
    gte(timeEntries.localDate, filters.from),
    lte(timeEntries.localDate, filters.to),
  ];

  // Role scoping enforced server-side in SQL (blocks URL userId tampering)
  if (permittedUserIds !== null) {
    conditions.push(inArray(timeEntries.userId, permittedUserIds));
  }

  if (filters.userId) {
    if (permittedUserIds === null || permittedUserIds.includes(filters.userId)) {
      conditions.push(eq(timeEntries.userId, filters.userId));
    } else {
      // Unauthorized userId filter returns zero rows instead of leaking data
      conditions.push(sql`false`);
    }
  }

  if (filters.projectId) {
    conditions.push(eq(timeEntries.projectId, filters.projectId));
  }

  if (filters.billable === "billable") {
    conditions.push(eq(timeEntries.billable, true));
  } else if (filters.billable === "non_billable") {
    conditions.push(eq(timeEntries.billable, false));
  }

  if (filters.status !== "all") {
    conditions.push(eq(timesheets.status, filters.status));
  }

  return conditions;
}

/**
 * Load dropdown filter options scoped strictly to the caller's role.
 */
export async function getReportFilterOptions(
  ctx: WorkspaceContext
): Promise<ReportFilterOptions> {
  const isAdmin = ctx.roles.includes("admin");
  const isManager = ctx.roles.includes("manager");

  const projectRows = await db
    .select({
      id: projects.id,
      name: projects.name,
      archivedAt: projects.archivedAt,
    })
    .from(projects)
    .where(eq(projects.workspaceId, ctx.workspaceId))
    .orderBy(asc(projects.name));

  let members: Array<{ id: string; name: string; email: string }> = [];
  if (isAdmin) {
    members = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(
        and(
          eq(memberships.workspaceId, ctx.workspaceId),
          isNull(users.deletedAt)
        )
      )
      .orderBy(asc(users.name));
  } else if (isManager) {
    members = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(
        and(
          eq(memberships.workspaceId, ctx.workspaceId),
          isNull(users.deletedAt),
          or(
            eq(memberships.userId, ctx.userId),
            and(
              eq(memberships.approverMembershipId, ctx.membershipId),
              eq(memberships.status, "active")
            )
          )
        )
      )
      .orderBy(asc(users.name));
  }

  const scopeLabel = isAdmin
    ? `Admin sees all ${ctx.workspaceName} workspace entries.`
    : isManager
      ? "Manager sees your own entries and direct reports."
      : "Member sees your own entries only.";

  return {
    projects: projectRows.map((p) => ({
      id: p.id,
      name: p.name,
      archived: p.archivedAt !== null,
    })),
    members,
    showMemberFilter: isAdmin || isManager,
    scopeLabel,
  };
}

/**
 * Fetch KPI totals, Summary rows, and paginated Detailed rows using identical SQL filters.
 */
export async function getReportData(
  ctx: WorkspaceContext,
  filters: ReportFilterState
): Promise<ReportData> {
  const permittedUserIds = await resolvePermittedUserIds(ctx);
  const whereClause = and(...buildWhereConditions(ctx, filters, permittedUserIds));

  const [totalsRows, summaryDbRows, detailedDbRows] = await Promise.all([
    db
      .select({
        totalSeconds: sql<number>`COALESCE(SUM(${timeEntries.durationSeconds}), 0)::int`,
        billableSeconds: sql<number>`COALESCE(SUM(CASE WHEN ${timeEntries.billable} THEN ${timeEntries.durationSeconds} ELSE 0 END), 0)::int`,
        detailedCount: sql<number>`COUNT(*)::int`,
      })
      .from(timeEntries)
      .innerJoin(timesheets, eq(timesheets.id, timeEntries.timesheetId))
      .where(whereClause),

    db
      .select({
        userId: users.id,
        memberName: users.name,
        projectId: projects.id,
        projectName: projects.name,
        taskId: tasks.id,
        taskName: tasks.name,
        billable: timeEntries.billable,
        status: timesheets.status,
        totalSeconds: sql<number>`COALESCE(SUM(${timeEntries.durationSeconds}), 0)::int`,
      })
      .from(timeEntries)
      .innerJoin(users, eq(users.id, timeEntries.userId))
      .innerJoin(projects, eq(projects.id, timeEntries.projectId))
      .leftJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .innerJoin(timesheets, eq(timesheets.id, timeEntries.timesheetId))
      .where(whereClause)
      .groupBy(
        users.id,
        users.name,
        projects.id,
        projects.name,
        tasks.id,
        tasks.name,
        timeEntries.billable,
        timesheets.status
      )
      .orderBy(
        asc(users.name),
        asc(projects.name),
        asc(tasks.name),
        desc(timeEntries.billable),
        asc(timesheets.status)
      ),

    db
      .select({
        id: timeEntries.id,
        localDate: timeEntries.localDate,
        memberName: users.name,
        projectName: projects.name,
        taskName: tasks.name,
        description: timeEntries.description,
        durationSeconds: timeEntries.durationSeconds,
        billable: timeEntries.billable,
        status: timesheets.status,
        source: timeEntries.source,
      })
      .from(timeEntries)
      .innerJoin(users, eq(users.id, timeEntries.userId))
      .innerJoin(projects, eq(projects.id, timeEntries.projectId))
      .leftJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .innerJoin(timesheets, eq(timesheets.id, timeEntries.timesheetId))
      .where(whereClause)
      .orderBy(desc(timeEntries.localDate), asc(users.name), asc(projects.name))
      .limit(PAGE_SIZE)
      .offset((filters.page - 1) * PAGE_SIZE),
  ]);

  const totalSeconds = Number(totalsRows[0]?.totalSeconds ?? 0);
  const billableSeconds = Number(totalsRows[0]?.billableSeconds ?? 0);
  const detailedCount = Number(totalsRows[0]?.detailedCount ?? 0);
  const billablePercent =
    totalSeconds > 0 ? Math.round((billableSeconds / totalSeconds) * 100) : 0;
  const totalPages = Math.max(1, Math.ceil(detailedCount / PAGE_SIZE));

  const summaryRows: ReportSummaryRow[] = summaryDbRows.map((r) => ({
    key: `${r.userId}::${r.projectId}::${r.taskId ?? "none"}::${r.billable ? "1" : "0"}::${r.status}`,
    memberName: r.memberName,
    projectName: r.projectName,
    taskName: r.taskName,
    totalSeconds: Number(r.totalSeconds) || 0,
    billable: r.billable,
    status: r.status,
  }));

  const detailedRows: ReportDetailedRow[] = detailedDbRows.map((r) => ({
    id: r.id,
    localDate: r.localDate,
    memberName: r.memberName,
    projectName: r.projectName,
    taskName: r.taskName,
    description: r.description,
    durationSeconds: r.durationSeconds,
    billable: r.billable,
    status: r.status,
    source: r.source,
  }));

  return {
    summaryRows,
    detailedRows,
    totals: {
      totalSeconds,
      billableSeconds,
      billablePercent,
      detailedCount,
      page: filters.page,
      pageSize: PAGE_SIZE,
      totalPages,
    },
  };
}

export interface CsvExportRow {
  Date: string;
  Member: string;
  Email: string;
  Project: string;
  Task: string;
  Description: string;
  Hours: string;
  DecimalHours: string;
  Billable: string;
  Source: string;
  Status: string;
}

/**
 * Fetch role-scoped detailed rows for CSV download using identical filter logic.
 */
export async function getReportExportRows(
  ctx: WorkspaceContext,
  filters: ReportFilterState
): Promise<CsvExportRow[]> {
  const permittedUserIds = await resolvePermittedUserIds(ctx);
  const whereClause = and(...buildWhereConditions(ctx, filters, permittedUserIds));

  const rows = await db
    .select({
      localDate: timeEntries.localDate,
      memberName: users.name,
      memberEmail: users.email,
      projectName: projects.name,
      taskName: tasks.name,
      description: timeEntries.description,
      durationSeconds: timeEntries.durationSeconds,
      billable: timeEntries.billable,
      source: timeEntries.source,
      status: timesheets.status,
    })
    .from(timeEntries)
    .innerJoin(users, eq(users.id, timeEntries.userId))
    .innerJoin(projects, eq(projects.id, timeEntries.projectId))
    .leftJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .innerJoin(timesheets, eq(timesheets.id, timeEntries.timesheetId))
    .where(whereClause)
    .orderBy(asc(timeEntries.localDate), asc(users.name), asc(projects.name));

  return rows.map((r) => {
    const safeSecs = Math.max(0, Math.floor(r.durationSeconds));
    const hours = Math.floor(safeSecs / 3600);
    const minutes = Math.floor((safeSecs % 3600) / 60);
    return {
      Date: r.localDate,
      Member: r.memberName,
      Email: r.memberEmail,
      Project: r.projectName,
      Task: r.taskName ?? "",
      Description: r.description,
      Hours: `${hours}:${String(minutes).padStart(2, "0")}`,
      DecimalHours: (safeSecs / 3600).toFixed(2),
      Billable: r.billable ? "Yes" : "No",
      Source: r.source,
      Status: r.status.charAt(0).toUpperCase() + r.status.slice(1),
    };
  });
}
