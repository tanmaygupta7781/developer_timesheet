"use server";

import { revalidatePath } from "next/cache";
import { requireMembership } from "@/server/auth";
import {
  acknowledgeEntryOverlap,
  createManualEntry,
  discardTimer,
  getTodayEntries,
  startTimer,
  stopTimer,
  updateActiveTimer,
  updateEntry,
  softDeleteEntry,
} from "@/server/tracking/service";

function refreshTimerAndWeek(slug: string) {
  revalidatePath(`/w/${slug}/timer`);
  revalidatePath(`/w/${slug}/timesheet/[weekStart]`, "page");
}

export async function getTodayEntriesAction(slug: string, localDate: unknown) {
  const ctx = await requireMembership(slug);
  return getTodayEntries(ctx, localDate);
}

export async function startTimerAction(slug: string, input: unknown) {
  const ctx = await requireMembership(slug);
  const result = await startTimer(ctx, input);
  refreshTimerAndWeek(slug);
  return result;
}

export async function stopTimerAction(slug: string, input: unknown) {
  const ctx = await requireMembership(slug);
  const result = await stopTimer(ctx, input);
  refreshTimerAndWeek(slug);
  return result;
}

export async function updateActiveTimerAction(slug: string, input: unknown) {
  const ctx = await requireMembership(slug);
  const result = await updateActiveTimer(ctx, input);
  refreshTimerAndWeek(slug);
  return result;
}

export async function discardTimerAction(slug: string, input: unknown) {
  const ctx = await requireMembership(slug);
  const result = await discardTimer(ctx, input);
  refreshTimerAndWeek(slug);
  return result;
}

export async function createManualEntryAction(slug: string, input: unknown) {
  const ctx = await requireMembership(slug);
  const result = await createManualEntry(ctx, input);
  refreshTimerAndWeek(slug);
  return result;
}

export async function updateEntryAction(slug: string, input: unknown) {
  const ctx = await requireMembership(slug);
  const result = await updateEntry(ctx, input);
  refreshTimerAndWeek(slug);
  return result;
}

export async function softDeleteEntryAction(slug: string, input: unknown) {
  const ctx = await requireMembership(slug);
  const result = await softDeleteEntry(ctx, input);
  refreshTimerAndWeek(slug);
  return result;
}

export async function acknowledgeEntryOverlapAction(slug: string, input: unknown) {
  const ctx = await requireMembership(slug);
  const result = await acknowledgeEntryOverlap(ctx, input);
  refreshTimerAndWeek(slug);
  return result;
}
