import { format, startOfWeek } from "date-fns";

/** Format integer seconds as H:MM (e.g. 5400 -> "1:30"). */
export function formatSecondsToHHMM(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  return `${hours}:${String(minutes).padStart(2, "0")}`;
}

/** Format integer seconds as decimal hours (e.g. 5400 -> "1.50"). */
export function formatSecondsToHours(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return (safe / 3600).toFixed(2);
}

/**
 * Format a YYYY-MM-DD date string or Date object as DD-MM-YYYY for display.
 * Parses YYYY-MM-DD strings directly so local timezones never shift the day.
 */
export function formatDateDDMMYYYY(value: string | Date): string {
  if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (match) {
      return `${match[3]}-${match[2]}-${match[1]}`;
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : format(parsed, "dd-MM-yyyy");
  }
  return format(value, "dd-MM-yyyy");
}

/** Return the Monday (or configured week start) as YYYY-MM-DD. */
export function getWeekStartDate(date: Date = new Date(), weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 1): string {
  return format(startOfWeek(date, { weekStartsOn }), "yyyy-MM-dd");
}

/**
 * Return true if a YYYY-MM-DD calendar date falls on Saturday (6) or Sunday (0).
 * Parsed in UTC so local time zones never shift the calendar day.
 */
export function isWeekend(localDate: string): boolean {
  const [y, m, d] = localDate.split("-").map(Number);
  if (!y || !m || !d) return false;
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 || day === 6;
}
