import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { workspaces } from "./workspaces";

/**
 * 4. projects — Company or client projects.
 * Client name is stored directly here for Basic Phase 1 (no separate clients table).
 * Use `archivedAt` instead of deleting projects that have time entries.
 */
export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code"),
    color: text("color").notNull().default("blue"),
    clientName: text("client_name"),
    billableDefault: boolean("billable_default").notNull().default(false),
    taskRequired: boolean("task_required").notNull().default(false),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("projects_workspace_id_id_uidx").on(t.workspaceId, t.id),
    unique("projects_workspace_id_code_uidx").on(t.workspaceId, t.code),
    uniqueIndex("projects_workspace_active_name_uidx")
      .on(t.workspaceId, sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} IS NULL`),
  ]
);

/**
 * 5. tasks — Work items or categories inside a single project (e.g. Development, QA, PAY-123).
 */
export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").notNull(),
    name: text("name").notNull(),
    externalRef: text("external_ref"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("tasks_project_id_id_uidx").on(t.projectId, t.id),
    foreignKey({
      name: "tasks_workspace_project_fk",
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("cascade"),
    uniqueIndex("tasks_project_active_name_uidx")
      .on(t.projectId, sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} IS NULL`),
    index("tasks_workspace_external_ref_idx").on(t.workspaceId, t.externalRef),
  ]
);

export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
