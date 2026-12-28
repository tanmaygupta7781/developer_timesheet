export type ApprovalTab = "pending" | "approved" | "rejected";

export type ApprovalTimesheetStatus =
  | "open"
  | "submitted"
  | "approved"
  | "rejected";

export type ApprovalEventAction =
  | "submit"
  | "withdraw"
  | "approve"
  | "reject"
  | "reopen"
  | "auto_approve";

export interface ApprovalQueueRow {
  timesheetId: string;
  userId: string;
  memberName: string;
  memberEmail: string;
  weekStart: string;
  status: ApprovalTimesheetStatus;
  totalSeconds: number;
  billableSeconds: number;
  submittedAt: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  decisionComment: string | null;
  selfApproved: boolean;
  version: number;
  isSelfTimesheet: boolean;
  canReopen: boolean;
}

export interface ApprovalsOverview {
  counts: {
    pending: number;
    approved: number;
    rejected: number;
  };
  pending: ApprovalQueueRow[];
  approved: ApprovalQueueRow[];
  rejected: ApprovalQueueRow[];
}

export interface ReviewSummaryRow {
  key: string;
  projectName: string;
  projectColor: string;
  taskName: string | null;
  daySeconds: [number, number, number, number, number, number, number];
  totalSeconds: number;
  billableSeconds: number;
}

export interface ReviewEntryItem {
  id: string;
  localDate: string;
  startAt: string | null;
  endAt: string | null;
  durationSeconds: number;
  projectName: string;
  projectColor: string;
  taskName: string | null;
  description: string;
  billable: boolean;
  source: "timer" | "manual";
  hasOverlap: boolean;
  overlapAckNote: string | null;
  needsReview: boolean;
  timeZone: string;
}

export interface ReviewApprovalEvent {
  id: string;
  action: ApprovalEventAction;
  fromStatus: ApprovalTimesheetStatus;
  toStatus: ApprovalTimesheetStatus;
  actorName: string;
  comment: string | null;
  totalSeconds: number;
  billableSeconds: number;
  createdAt: string;
}

export interface TimesheetReviewDetail {
  timesheetId: string;
  userId: string;
  memberName: string;
  memberEmail: string;
  weekStart: string;
  status: ApprovalTimesheetStatus;
  version: number;
  submittedAt: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  decisionComment: string | null;
  selfApproved: boolean;
  totalSeconds: number;
  billableSeconds: number;
  isSelfTimesheet: boolean;
  isSoleAdmin: boolean;
  canDecide: boolean;
  cannotDecideReason: string | null;
  canReopen: boolean;
  weekDates: string[];
  summaryRows: ReviewSummaryRow[];
  dayTotals: [number, number, number, number, number, number, number];
  entriesByDate: Array<{ localDate: string; totalSeconds: number; entries: ReviewEntryItem[] }>;
  events: ReviewApprovalEvent[];
}

export interface ActiveTimerBannerData {
  projectName: string;
  taskName: string | null;
  description: string;
  startedAt: string;
  serverNow: string;
  version: number;
}

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string };

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function parseIsoUtc(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1));
}

export function addDaysIso(isoDate: string, days: number): string {
  const dt = parseIsoUtc(isoDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** Format week range matching "Dec 14 – Dec 20" (adds year if requested). */
export function formatWeekRange(weekStart: string, includeYear = false): string {
  const start = parseIsoUtc(weekStart);
  const end = parseIsoUtc(addDaysIso(weekStart, 6));
  const startLabel = `${MONTH_SHORT[start.getUTCMonth()]} ${start.getUTCDate()}`;
  const endLabel = `${MONTH_SHORT[end.getUTCMonth()]} ${end.getUTCDate()}`;
  if (includeYear) {
    if (start.getUTCFullYear() !== end.getUTCFullYear()) {
      return `${startLabel}, ${start.getUTCFullYear()} – ${endLabel}, ${end.getUTCFullYear()}`;
    }
    return `${startLabel} – ${endLabel}, ${end.getUTCFullYear()}`;
  }
  return `${startLabel} – ${endLabel}`;
}

export function formatDayHeader(isoDate: string): { weekday: string; dayLabel: string } {
  const dt = parseIsoUtc(isoDate);
  return {
    weekday: DAY_SHORT[dt.getUTCDay()],
    dayLabel: `${MONTH_SHORT[dt.getUTCMonth()]} ${dt.getUTCDate()}`,
  };
}

export function formatLongDate(isoDate: string): string {
  const dt = parseIsoUtc(isoDate);
  return `${DAY_SHORT[dt.getUTCDay()]}, ${MONTH_SHORT[dt.getUTCMonth()]} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}`;
}

/** Format integer seconds as H:MM with 2-digit hours when needed (e.g. 50400 -> "14:00"). */
export function formatDurationHM(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  return `${hours}:${String(minutes).padStart(2, "0")}`;
}

/** Format integer seconds as HH:MM:SS for the live running timer clock. */
export function formatElapsedHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatDateTime(isoString: string | null): string {
  if (!isoString) return "—";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(dt);
}

export function formatTimeOnly(isoString: string | null, timeZone: string): string {
  if (!isoString) return "";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
    }).format(dt);
  } catch {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(dt);
  }
}

export function getProjectDotClass(color: string): string {
  switch (color) {
    case "emerald":
    case "green":
      return "bg-emerald-500";
    case "purple":
    case "violet":
      return "bg-purple-500";
    case "amber":
    case "orange":
      return "bg-amber-500";
    case "rose":
    case "red":
      return "bg-rose-500";
    case "cyan":
    case "teal":
      return "bg-teal-500";
    case "blue":
    default:
      return "bg-blue-600";
  }
}
