import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { projects, tasks, type Project, type Task } from "@/db/schema";
import { canManageProjects } from "@/lib/permissions";
import {
  createProjectSchema,
  createTaskSchema,
  updateProjectSchema,
  updateTaskSchema,
} from "@/lib/schemas";
import type { WorkspaceContext } from "@/server/auth";
import { getPgError, isUniqueViolation } from "@/server/shared/db-errors";
import { AppError } from "@/server/shared/errors";

export type ProjectWithTasks = Project & {
  tasks: Task[];
};

const assertCanManage = (ctx: WorkspaceContext) => {
  if (!canManageProjects(ctx.roles)) {
    throw new AppError(
      "FORBIDDEN",
      403,
      "Only managers and admins can manage projects and tasks."
    );
  }
}

const getDuplicateProjectMessage = (err: unknown): string | null => {
  const pgErr = getPgError(err);
  if (pgErr?.code !== "23505") return null;
  if (pgErr.constraint === "projects_workspace_id_code_uidx") {
    return "A project with this code already exists.";
  }
  if (pgErr.constraint === "projects_workspace_active_name_uidx") {
    return "An active project with this name already exists.";
  }
  return "A project with this name or code already exists.";
};

/**
 * List all projects in the workspace along with their nested tasks.
 * Shared helper usable by Projects page, Timer, My Week, and Reports.
 */
export async function getProjectsWithTasks(
  ctx: WorkspaceContext,
  options?: { onlyActive?: boolean }
): Promise<ProjectWithTasks[]> {
  const onlyActive = options?.onlyActive ?? false;

  const [projectRows, taskRows] = await Promise.all([
    db
      .select()
      .from(projects)
      .where(
        onlyActive
          ? and(
              eq(projects.workspaceId, ctx.workspaceId),
              isNull(projects.archivedAt)
            )
          : eq(projects.workspaceId, ctx.workspaceId)
      )
      .orderBy(asc(projects.archivedAt), asc(projects.name)),
    db
      .select()
      .from(tasks)
      .where(
        onlyActive
          ? and(eq(tasks.workspaceId, ctx.workspaceId), isNull(tasks.archivedAt))
          : eq(tasks.workspaceId, ctx.workspaceId)
      )
      .orderBy(asc(tasks.archivedAt), asc(tasks.name)),
  ]);

  const tasksByProject = new Map<string, Task[]>();
  for (const t of taskRows) {
    const list = tasksByProject.get(t.projectId) ?? [];
    list.push(t);
    tasksByProject.set(t.projectId, list);
  }

  return projectRows.map((p) => ({
    ...p,
    tasks: tasksByProject.get(p.id) ?? [],
  }));
}

export async function createProject(
  ctx: WorkspaceContext,
  rawInput: unknown
): Promise<Project> {
  assertCanManage(ctx);
  const parsed = createProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      parsed.error.issues[0]?.message ?? "Invalid project data."
    );
  }

  const { name, code, clientName, billableDefault } = parsed.data;

  try {
    const [created] = await db
      .insert(projects)
      .values({
        workspaceId: ctx.workspaceId,
        name,
        code: code ? code.toUpperCase() : null,
        clientName: clientName || null,
        billableDefault,
      })
      .returning();

    return created;
  } catch (err) {
    const dupMsg = getDuplicateProjectMessage(err);
    if (dupMsg) {
      throw new AppError("VALIDATION_FAILED", 409, dupMsg);
    }
    throw err;
  }
}

export async function updateProject(
  ctx: WorkspaceContext,
  rawInput: unknown
): Promise<Project> {
  assertCanManage(ctx);
  const parsed = updateProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      parsed.error.issues[0]?.message ?? "Invalid project data."
    );
  }

  const { id, name, code, clientName, billableDefault, expectedVersion } =
    parsed.data;

  const [existing] = await db
    .select({ archivedAt: projects.archivedAt })
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.workspaceId, ctx.workspaceId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "Project not found.");
  }
  if (existing.archivedAt) {
    throw new AppError(
      "PROJECT_ARCHIVED",
      422,
      "Restore this project before editing it."
    );
  }

  try {
    const [updated] = await db
      .update(projects)
      .set({
        name,
        code: code ? code.toUpperCase() : null,
        clientName: clientName || null,
        billableDefault,
        version: sql`${projects.version} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(projects.id, id),
          eq(projects.workspaceId, ctx.workspaceId),
          expectedVersion !== undefined
            ? eq(projects.version, expectedVersion)
            : undefined
        )
      )
      .returning();

    if (!updated) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This project was updated by someone else. Please refresh and try again."
      );
    }

    return updated;
  } catch (err) {
    const dupMsg = getDuplicateProjectMessage(err);
    if (dupMsg) {
      throw new AppError("VALIDATION_FAILED", 409, dupMsg);
    }
    throw err;
  }
}

export async function toggleArchiveProject(
  ctx: WorkspaceContext,
  projectId: string,
  expectedVersion?: number
): Promise<Project> {
  assertCanManage(ctx);

  const [existing] = await db
    .select()
    .from(projects)
    .where(
      and(eq(projects.id, projectId), eq(projects.workspaceId, ctx.workspaceId))
    )
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "Project not found.");
  }

  try {
    const [updated] = await db
      .update(projects)
      .set({
        archivedAt: existing.archivedAt ? null : new Date(),
        version: sql`${projects.version} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(projects.id, projectId),
          eq(projects.workspaceId, ctx.workspaceId),
          expectedVersion !== undefined
            ? eq(projects.version, expectedVersion)
            : undefined
        )
      )
      .returning();

    if (!updated) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This project was updated by someone else. Please refresh and try again."
      );
    }

    return updated;
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(
        "VALIDATION_FAILED",
        409,
        "Cannot restore: another active project already uses this name."
      );
    }
    throw err;
  }
}

export async function createTask(
  ctx: WorkspaceContext,
  rawInput: unknown
): Promise<Task> {
  assertCanManage(ctx);
  const parsed = createTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      parsed.error.issues[0]?.message ?? "Invalid task data."
    );
  }

  const { projectId, name, externalRef } = parsed.data;

  const [project] = await db
    .select({ id: projects.id, archivedAt: projects.archivedAt })
    .from(projects)
    .where(
      and(eq(projects.id, projectId), eq(projects.workspaceId, ctx.workspaceId))
    )
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", 404, "Project not found.");
  }
  if (project.archivedAt) {
    throw new AppError(
      "PROJECT_ARCHIVED",
      422,
      "Restore this project before adding tasks."
    );
  }

  try {
    const [created] = await db
      .insert(tasks)
      .values({
        workspaceId: ctx.workspaceId,
        projectId,
        name,
        externalRef: externalRef || null,
      })
      .returning();

    return created;
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(
        "VALIDATION_FAILED",
        409,
        "An active task with this name already exists in this project."
      );
    }
    throw err;
  }
}

export async function updateTask(
  ctx: WorkspaceContext,
  rawInput: unknown
): Promise<Task> {
  assertCanManage(ctx);
  const parsed = updateTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      parsed.error.issues[0]?.message ?? "Invalid task data."
    );
  }

  const { id, name, externalRef, expectedVersion } = parsed.data;

  try {
    const [updated] = await db
      .update(tasks)
      .set({
        name,
        externalRef: externalRef || null,
        version: sql`${tasks.version} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tasks.id, id),
          eq(tasks.workspaceId, ctx.workspaceId),
          expectedVersion !== undefined
            ? eq(tasks.version, expectedVersion)
            : undefined
        )
      )
      .returning();

    if (!updated) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This task was updated by someone else. Please refresh and try again."
      );
    }

    return updated;
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(
        "VALIDATION_FAILED",
        409,
        "An active task with this name already exists in this project."
      );
    }
    throw err;
  }
}

export async function toggleArchiveTask(
  ctx: WorkspaceContext,
  taskId: string,
  expectedVersion?: number
): Promise<Task> {
  assertCanManage(ctx);

  const [existing] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.workspaceId, ctx.workspaceId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "Task not found.");
  }

  try {
    const [updated] = await db
      .update(tasks)
      .set({
        archivedAt: existing.archivedAt ? null : new Date(),
        version: sql`${tasks.version} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tasks.id, taskId),
          eq(tasks.workspaceId, ctx.workspaceId),
          expectedVersion !== undefined
            ? eq(tasks.version, expectedVersion)
            : undefined
        )
      )
      .returning();

    if (!updated) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This task was updated by someone else. Please refresh and try again."
      );
    }

    return updated;
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(
        "VALIDATION_FAILED",
        409,
        "Cannot restore: another active task already uses this name."
      );
    }
    throw err;
  }
}
