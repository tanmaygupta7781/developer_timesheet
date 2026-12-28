"use server";

import { revalidatePath } from "next/cache";
import { requireMembership } from "@/server/auth";
import {
  getWeekTimesheet,
  submitTimesheet,
  withdrawTimesheet,
} from "@/server/timesheets/submit";

function refreshWeek(slug: string) {
  revalidatePath(`/w/${slug}/timesheet/[weekStart]`, "page");
}

export async function getWeekTimesheetAction(slug: string, weekStart: unknown) {
  const ctx = await requireMembership(slug);
  return getWeekTimesheet(ctx, weekStart);
}

export async function submitTimesheetAction(slug: string, input: unknown) {
  const ctx = await requireMembership(slug);
  const result = await submitTimesheet(ctx, input);
  refreshWeek(slug);
  return result;
}

export async function withdrawTimesheetAction(slug: string, input: unknown) {
  const ctx = await requireMembership(slug);
  const result = await withdrawTimesheet(ctx, input);
  refreshWeek(slug);
  return result;
}
