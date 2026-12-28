"use client";

import { TZDate } from "@date-fns/tz";

export interface TrackingProject {
  id: string;
  name: string;
  code: string | null;
  color: string;
  billableDefault: boolean;
  taskRequired: boolean;
  tasks: Array<{ id: string; name: string }>;
}

export interface TimeEntry {
  id: string;
  projectId: string;
  projectName: string;
  taskId: string | null;
  taskName: string | null;
  timesheetId: string;
  description: string;
  startAt: string | null;
  endAt: string | null;
  durationSeconds: number;
  localDate: string;
  timeZone: string;
  billable: boolean;
  source: "timer" | "manual";
  hasOverlap: boolean;
  overlapAckNote: string | null;
  autoStopped: boolean;
  needsReview: boolean;
  version: number;
}

export interface ActiveTimer {
  userId: string;
  workspaceId: string;
  projectId: string;
  taskId: string | null;
  description: string;
  billable: boolean;
  startedAt: string;
  timeZone: string;
  version: number;
}

interface ApiErrorPayload {
  error?: { message?: string };
}

export async function apiFetch<T>(
  input: string,
  init: RequestInit = {}
): Promise<T> {
  const response = await fetch(input, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });

  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      (payload as ApiErrorPayload).error?.message;
    throw new Error(
      typeof message === "string" && message
        ? message
        : `Request failed (${response.status}).`
    );
  }
  return payload as T;
}

export function todayInTimeZone(timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function localTimeToIso(localDate: string, localTime: string, timeZone: string) {
  const [year, month, day] = localDate.split("-").map(Number);
  const [hour, minute] = localTime.split(":").map(Number);
  const zonedDate = new TZDate(year, month - 1, day, hour, minute, timeZone);
  if (
    !Number.isFinite(zonedDate.getTime()) ||
    zonedDate.getFullYear() !== year ||
    zonedDate.getMonth() !== month - 1 ||
    zonedDate.getDate() !== day ||
    zonedDate.getHours() !== hour ||
    zonedDate.getMinutes() !== minute
  ) {
    throw new Error("That local time does not exist in the selected time zone.");
  }
  return new Date(zonedDate.getTime()).toISOString();
}

export function dateTimeForInput(instant: string | null, timeZone: string) {
  if (!instant) return { date: "", time: "" };
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).formatToParts(new Date(instant));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

export function formatClock(totalSeconds: number) {
  const value = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const seconds = value % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatDuration(totalSeconds: number) {
  const value = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  return `${hours}:${String(minutes).padStart(2, "0")}`;
}

export function formatTime(instant: string | null, timeZone: string) {
  if (!instant) return "—";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(instant));
}
