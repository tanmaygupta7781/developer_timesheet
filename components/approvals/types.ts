import { formatDateDDMMYYYY } from "@/lib/time";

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

/** Format week range as DD-MM-YYYY – DD-MM-YYYY. */
export function formatWeekRange(weekStart: string, includeYear = false): string {
  void includeYear;
  return `${formatDateDDMMYYYY(weekStart)} – ${formatDateDDMMYYYY(addDaysIso(weekStart, 6))}`;
}

export function formatDayHeader(isoDate: string): { weekday: string; dayLabel: string } {
  const dt = parseIsoUtc(isoDate);
  return {
    weekday: DAY_SHORT[dt.getUTCDay()],
    dayLabel: formatDateDDMMYYYY(isoDate).slice(0, 5),
  };
}

export function formatLongDate(isoDate: string): string {
  const dt = parseIsoUtc(isoDate);
  return `${DAY_SHORT[dt.getUTCDay()]}, ${formatDateDDMMYYYY(isoDate)}`;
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
  const timePart = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(dt);
  return `${formatDateDDMMYYYY(dt)} ${timePart}`;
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
