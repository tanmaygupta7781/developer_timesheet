"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rejectTimesheetSchema } from "@/lib/schemas";
import { requireMembership } from "@/server/auth";
import { AppError } from "@/server/shared/errors";
import {
  approveTimesheet,
  getTimesheetReviewDetail,
  rejectTimesheet,
  reopenTimesheet,
  stopActiveTimerFromBanner,
} from "@/server/timesheets/approvals";
import type {
  ActionResult,
  TimesheetReviewDetail,
} from "@/components/approvals/types";

const idVersionSchema = z.object({
  timesheetId: z.string().uuid(),
  expectedVersion: z.number().int().positive(),
});

const rejectActionSchema = rejectTimesheetSchema.extend({
  expectedVersion: z.number().int().positive(),
});

const reopenActionSchema = z.object({
  timesheetId: z.string().uuid(),
  expectedVersion: z.number().int().positive(),
  reason: z
    .string()
    .trim()
    .min(5, "Please provide a reason (at least 5 characters).")
    .max(2000),
});

function toErrorResult<T>(err: unknown): ActionResult<T> {
  if (err instanceof AppError) {
    return { ok: false, error: err.message, code: err.code };
  }
  console.error("[approvals action error]", err);
  return { ok: false, error: "Something went wrong. Please try again." };
}

function revalidateApprovals(slug: string) {
  revalidatePath(`/w/${slug}/approvals`);
  revalidatePath("/w/[slug]", "layout");
}

export async function fetchReviewDetailAction(
  slug: string,
  timesheetId: string
): Promise<ActionResult<TimesheetReviewDetail>> {
  try {
    const parsedId = z.string().uuid().safeParse(timesheetId);
    if (!parsedId.success) {
      return { ok: false, error: "Invalid timesheet ID." };
    }
    const ctx = await requireMembership(slug);
    const detail = await getTimesheetReviewDetail(ctx, parsedId.data);
    return { ok: true, data: detail };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function approveTimesheetAction(
  slug: string,
  timesheetId: string,
  expectedVersion: number
): Promise<ActionResult> {
  try {
    const parsed = idVersionSchema.safeParse({ timesheetId, expectedVersion });
    if (!parsed.success) {
      return { ok: false, error: "Invalid request parameters." };
    }
    const ctx = await requireMembership(slug);
    await approveTimesheet(
      ctx,
      parsed.data.timesheetId,
      parsed.data.expectedVersion
    );
    revalidateApprovals(slug);
    return { ok: true, data: undefined };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function rejectTimesheetAction(
  slug: string,
  timesheetId: string,
  expectedVersion: number,
  comment: string
): Promise<ActionResult> {
  try {
    const parsed = rejectActionSchema.safeParse({
      timesheetId,
      expectedVersion,
      comment,
    });
    if (!parsed.success) {
      const msg =
        parsed.error.issues[0]?.message ??
        "Please enter a rejection reason (min 5 characters).";
      return { ok: false, error: msg, code: "VALIDATION_FAILED" };
    }
    const ctx = await requireMembership(slug);
    await rejectTimesheet(
      ctx,
      parsed.data.timesheetId,
      parsed.data.expectedVersion,
      parsed.data.comment
    );
    revalidateApprovals(slug);
    return { ok: true, data: undefined };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function reopenTimesheetAction(
  slug: string,
  timesheetId: string,
  expectedVersion: number,
  reason: string
): Promise<ActionResult> {
  try {
    const parsed = reopenActionSchema.safeParse({
      timesheetId,
      expectedVersion,
      reason,
    });
    if (!parsed.success) {
      const msg =
        parsed.error.issues[0]?.message ??
        "Please enter a reason for reopening (min 5 characters).";
      return { ok: false, error: msg, code: "VALIDATION_FAILED" };
    }
    const ctx = await requireMembership(slug);
    await reopenTimesheet(
      ctx,
      parsed.data.timesheetId,
      parsed.data.expectedVersion,
      parsed.data.reason
    );
    revalidateApprovals(slug);
    return { ok: true, data: undefined };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function stopRunningTimerAction(
  slug: string,
  expectedVersion: number
): Promise<ActionResult> {
  try {
    const parsed = z.number().int().positive().safeParse(expectedVersion);
    if (!parsed.success) {
      return { ok: false, error: "Invalid timer state." };
    }
    const ctx = await requireMembership(slug);
    await stopActiveTimerFromBanner(ctx, parsed.data);
    revalidateApprovals(slug);
    revalidatePath(`/w/${slug}/timer`);
    revalidatePath(`/w/${slug}/reports`);
    return { ok: true, data: undefined };
  } catch (err) {
    return toErrorResult(err);
  }
}
