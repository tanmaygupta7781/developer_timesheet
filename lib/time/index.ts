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

/** Return the Monday (or configured week start) as YYYY-MM-DD. */
export function getWeekStartDate(date: Date = new Date(), weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 1): string {
  return format(startOfWeek(date, { weekStartsOn }), "yyyy-MM-dd");
}
