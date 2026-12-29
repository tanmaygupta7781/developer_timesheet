import { formatDateDDMMYYYY } from "@/lib/time";

export type ReportViewMode = "summary" | "detailed";
export type ReportBillableFilter = "all" | "billable" | "non_billable";
export type ReportStatusFilter =
  | "all"
  | "open"
  | "submitted"
  | "approved"
  | "rejected";

export type ReportDatePreset =
  | "this_month"
  | "last_month"
  | "this_week"
  | "last_week"
  | "last_30_days"
  | "this_year"
  | "custom";

export interface ReportFilterState {
  from: string;
  to: string;
  preset: ReportDatePreset;
  projectId: string;
  userId: string;
  billable: ReportBillableFilter;
  status: ReportStatusFilter;
  view: ReportViewMode;
  page: number;
}

export interface ReportSummaryRow {
  key: string;
  memberName: string;
  projectName: string;
  taskName: string | null;
  totalSeconds: number;
  billable: boolean;
  status: "open" | "submitted" | "approved" | "rejected";
}

export interface ReportDetailedRow {
  id: string;
  localDate: string;
  memberName: string;
  projectName: string;
  taskName: string | null;
  description: string;
  durationSeconds: number;
  billable: boolean;
  status: "open" | "submitted" | "approved" | "rejected";
  source: "timer" | "manual";
}

export interface ReportTotals {
  totalSeconds: number;
  billableSeconds: number;
  billablePercent: number;
  detailedCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ReportData {
  summaryRows: ReportSummaryRow[];
  detailedRows: ReportDetailedRow[];
  totals: ReportTotals;
}

export interface ReportFilterOptions {
  projects: Array<{ id: string; name: string; archived: boolean }>;
  members: Array<{ id: string; name: string; email: string }>;
  showMemberFilter: boolean;
  scopeLabel: string;
}

function toIsoDateUtc(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

export function getPresetDateRange(
  preset: Exclude<ReportDatePreset, "custom">,
  now: Date = new Date()
): { from: string; to: string } {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const date = now.getUTCDate();
  const day = now.getUTCDay(); // 0 = Sun ... 6 = Sat

  switch (preset) {
    case "this_month": {
      const start = new Date(Date.UTC(year, month, 1));
      const end = new Date(Date.UTC(year, month + 1, 0));
      return { from: toIsoDateUtc(start), to: toIsoDateUtc(end) };
    }
    case "last_month": {
      const start = new Date(Date.UTC(year, month - 1, 1));
      const end = new Date(Date.UTC(year, month, 0));
      return { from: toIsoDateUtc(start), to: toIsoDateUtc(end) };
    }
    case "this_week": {
      const diffToMonday = day === 0 ? -6 : 1 - day;
      const start = new Date(Date.UTC(year, month, date + diffToMonday));
      const end = new Date(Date.UTC(year, month, date + diffToMonday + 6));
      return { from: toIsoDateUtc(start), to: toIsoDateUtc(end) };
    }
    case "last_week": {
      const diffToMonday = day === 0 ? -6 : 1 - day;
      const start = new Date(Date.UTC(year, month, date + diffToMonday - 7));
      const end = new Date(Date.UTC(year, month, date + diffToMonday - 1));
      return { from: toIsoDateUtc(start), to: toIsoDateUtc(end) };
    }
    case "last_30_days": {
      const end = new Date(Date.UTC(year, month, date));
      const start = new Date(Date.UTC(year, month, date - 29));
      return { from: toIsoDateUtc(start), to: toIsoDateUtc(end) };
    }
    case "this_year": {
      const start = new Date(Date.UTC(year, 0, 1));
      const end = new Date(Date.UTC(year, 11, 31));
      return { from: toIsoDateUtc(start), to: toIsoDateUtc(end) };
    }
  }
}

/** Format date range as DD-MM-YYYY – DD-MM-YYYY. */
export function formatDateRangeLabel(from: string, to: string): string {
  return `${formatDateDDMMYYYY(from)} – ${formatDateDDMMYYYY(to)}`;
}

export function formatShortDate(isoDate: string): string {
  return formatDateDDMMYYYY(isoDate);
}

/** Format integer seconds as H:MM (e.g. 403200 -> "112:00", 28800 -> "8:00"). */
export function formatReportHours(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  return `${hours}:${String(minutes).padStart(2, "0")}`;
}

export function buildReportQueryString(
  filters: Partial<ReportFilterState> & { slug?: string }
): string {
  const params = new URLSearchParams();
  if (filters.slug) params.set("slug", filters.slug);
  if (filters.preset) params.set("preset", filters.preset);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.projectId) params.set("projectId", filters.projectId);
  if (filters.userId) params.set("userId", filters.userId);
  if (filters.billable && filters.billable !== "all") {
    params.set("billable", filters.billable);
  }
  if (filters.status && filters.status !== "all") {
    params.set("status", filters.status);
  }
  if (filters.view && filters.view !== "summary") {
    params.set("view", filters.view);
  }
  if (filters.page && filters.page > 1) {
    params.set("page", String(filters.page));
  }
  return params.toString();
}
