"use server";

import { revalidatePath } from "next/cache";
import { requireMembership } from "@/server/auth";
import {
  createProject,
  createTask,
  toggleArchiveProject,
  toggleArchiveTask,
  updateProject,
  updateTask,
} from "@/server/catalog/service";
import { AppError } from "@/server/shared/errors";

export type ActionResult<T = void> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

function toErrorResult(err: unknown): { ok: false; error: string } {
  if (err instanceof AppError) {
    return { ok: false, error: err.message };
  }
  console.error("Projects action error:", err);
  return { ok: false, error: "Something went wrong. Please try again." };
}

export async function createProjectAction(
  slug: string,
  input: unknown
): Promise<ActionResult> {
  try {
    const ctx = await requireMembership(slug);
    await createProject(ctx, input);
    revalidatePath(`/w/${slug}/projects`);
    return { ok: true };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function updateProjectAction(
  slug: string,
  input: unknown
): Promise<ActionResult> {
  try {
    const ctx = await requireMembership(slug);
    await updateProject(ctx, input);
    revalidatePath(`/w/${slug}/projects`);
    return { ok: true };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function toggleArchiveProjectAction(
  slug: string,
  projectId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireMembership(slug);
    await toggleArchiveProject(ctx, projectId);
    revalidatePath(`/w/${slug}/projects`);
    return { ok: true };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function createTaskAction(
  slug: string,
  input: unknown
): Promise<ActionResult> {
  try {
    const ctx = await requireMembership(slug);
    await createTask(ctx, input);
    revalidatePath(`/w/${slug}/projects`);
    return { ok: true };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function updateTaskAction(
  slug: string,
  input: unknown
): Promise<ActionResult> {
  try {
    const ctx = await requireMembership(slug);
    await updateTask(ctx, input);
    revalidatePath(`/w/${slug}/projects`);
    return { ok: true };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function toggleArchiveTaskAction(
  slug: string,
  taskId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireMembership(slug);
    await toggleArchiveTask(ctx, taskId);
    revalidatePath(`/w/${slug}/projects`);
    return { ok: true };
  } catch (err) {
    return toErrorResult(err);
  }
}
