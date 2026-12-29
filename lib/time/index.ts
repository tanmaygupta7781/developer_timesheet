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

export function getWeekDates(weekStart: string): Array<{ date: string; label: string }> {
  const start = new Date(`${weekStart}T00:00:00.000Z`);
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== weekStart) {
    throw new RangeError("weekStart must be a valid YYYY-MM-DD date");
  }

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    const isoDate = date.toISOString().slice(0, 10);
    const label = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      timeZone: "UTC",
    }).format(date);
    return { date: isoDate, label };
  });
}

export function computeDurationSeconds(startAt: Date | string, endAt: Date | string): number {
  const start = startAt instanceof Date ? startAt.getTime() : Date.parse(startAt);
  const end = endAt instanceof Date ? endAt.getTime() : Date.parse(endAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    throw new RangeError("startAt and endAt must be valid timestamps");
  }
  return Math.floor((end - start) / 1000);
}

export function hasTimeOverlap(
  aStart: Date | string,
  aEnd: Date | string,
  bStart: Date | string,
  bEnd: Date | string
): boolean {
  const aStartMs = aStart instanceof Date ? aStart.getTime() : Date.parse(aStart);
  const aEndMs = aEnd instanceof Date ? aEnd.getTime() : Date.parse(aEnd);
  const bStartMs = bStart instanceof Date ? bStart.getTime() : Date.parse(bStart);
  const bEndMs = bEnd instanceof Date ? bEnd.getTime() : Date.parse(bEnd);
  if (![aStartMs, aEndMs, bStartMs, bEndMs].every(Number.isFinite)) {
    throw new RangeError("Time overlap inputs must be valid timestamps");
  }
  return aStartMs < bEndMs && bStartMs < aEndMs;
}

export function getWeekStartForDate(localDate: string, weekStartIso: number): string {
  const date = new Date(`${localDate}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== localDate) {
    throw new RangeError("localDate must be a valid YYYY-MM-DD date");
  }
  if (!Number.isInteger(weekStartIso) || weekStartIso < 1 || weekStartIso > 7) {
    throw new RangeError("weekStartIso must be between 1 and 7");
  }

  const weekStartDay = weekStartIso % 7;
  const daysSinceWeekStart = (date.getUTCDay() - weekStartDay + 7) % 7;
  date.setUTCDate(date.getUTCDate() - daysSinceWeekStart);
  return date.toISOString().slice(0, 10);
}

export function getLocalDateForTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
