import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { projects, tasks } from "./catalog";
import { timesheets } from "./timesheets";
import { memberships, workspaces } from "./workspaces";

export const timeEntrySourceEnum = pgEnum("time_entry_source", [
  "timer",
  "manual",
]);

/**
 * 8. active_timers — Currently running live timer.
 * `userId` is the Primary Key so PostgreSQL enforces max 1 running timer per user (BR-01).
 */
export const activeTimers = pgTable(
  "active_timers",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").notNull(),
    taskId: uuid("task_id"),
    description: text("description").notNull().default(""),
    billable: boolean("billable").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    timeZone: text("time_zone").notNull().default("UTC"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "active_timers_membership_fk",
      columns: [t.workspaceId, t.userId],
      foreignColumns: [memberships.workspaceId, memberships.userId],
    }),
    foreignKey({
      name: "active_timers_workspace_project_fk",
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }),
    foreignKey({
      name: "active_timers_project_task_fk",
      columns: [t.projectId, t.taskId],
      foreignColumns: [tasks.projectId, tasks.id],
    }),
  ]
);

/**
 * 9. time_entries — All completed time logs (from live timer or manual entry).
 * Durations are stored in integer seconds (1..86400) for exact math.
 * Soft-deleted via `deletedAt`.
 */
export const timeEntries = pgTable(
  "time_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").notNull(),
    taskId: uuid("task_id"),
    timesheetId: uuid("timesheet_id").notNull(),
    description: text("description").notNull().default(""),
    startAt: timestamp("start_at", { withTimezone: true }),
    endAt: timestamp("end_at", { withTimezone: true }),
    durationSeconds: integer("duration_seconds").notNull(),
    localDate: date("local_date", { mode: "string" }).notNull(), // YYYY-MM-DD in entry timeZone
    timeZone: text("time_zone").notNull().default("UTC"),
    billable: boolean("billable").notNull().default(false),
    source: timeEntrySourceEnum("source").notNull().default("manual"),
    hasOverlap: boolean("has_overlap").notNull().default(false),
    overlapAckNote: text("overlap_ack_note"),
    autoStopped: boolean("auto_stopped").notNull().default(false),
    needsReview: boolean("needs_review").notNull().default(false),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "time_entries_workspace_project_fk",
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }),
    foreignKey({
      name: "time_entries_project_task_fk",
      columns: [t.projectId, t.taskId],
      foreignColumns: [tasks.projectId, tasks.id],
    }),
    foreignKey({
      name: "time_entries_workspace_timesheet_fk",
      columns: [t.workspaceId, t.timesheetId],
      foreignColumns: [timesheets.workspaceId, timesheets.id],
    }),
    check(
      "time_entries_start_end_pair_check",
      sql`(${t.startAt} IS NULL) = (${t.endAt} IS NULL)`
    ),
    check(
      "time_entries_end_after_start_check",
      sql`${t.endAt} IS NULL OR ${t.endAt} > ${t.startAt}`
    ),
    check(
      "time_entries_duration_bounds_check",
      sql`${t.durationSeconds} BETWEEN 1 AND 86400`
    ),
    index("time_entries_workspace_user_date_idx")
      .on(t.workspaceId, t.userId, t.localDate)
      .where(sql`${t.deletedAt} IS NULL`),
    index("time_entries_workspace_project_date_idx")
      .on(t.workspaceId, t.projectId, t.localDate)
      .where(sql`${t.deletedAt} IS NULL`),
    index("time_entries_timesheet_idx")
      .on(t.timesheetId)
      .where(sql`${t.deletedAt} IS NULL`),
    index("time_entries_user_start_end_idx")
      .on(t.userId, t.startAt, t.endAt)
      .where(sql`${t.deletedAt} IS NULL AND ${t.startAt} IS NOT NULL`),
  ]
);

export type ActiveTimer = typeof activeTimers.$inferSelect;
export type NewActiveTimer = typeof activeTimers.$inferInsert;
export type TimeEntry = typeof timeEntries.$inferSelect;
export type NewTimeEntry = typeof timeEntries.$inferInsert;
