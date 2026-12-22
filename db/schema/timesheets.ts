import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { workspaces } from "./workspaces";

export const timesheetStatusEnum = pgEnum("timesheet_status", [
  "open",
  "submitted",
  "approved",
  "rejected",
]);

export const approvalActionEnum = pgEnum("approval_action", [
  "submit",
  "withdraw",
  "approve",
  "reject",
  "reopen",
  "auto_approve",
]);

/**
 * 6. timesheets — One weekly envelope per user per workspace per week.
 */
export const timesheets = pgTable(
  "timesheets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    weekStart: date("week_start", { mode: "string" }).notNull(), // YYYY-MM-DD (Monday)
    status: timesheetStatusEnum("status").notNull().default("open"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: uuid("decided_by").references(() => users.id, {
      onDelete: "set null",
    }),
    decisionComment: text("decision_comment"),
    selfApproved: boolean("self_approved").notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("timesheets_workspace_id_id_uidx").on(t.workspaceId, t.id),
    unique("timesheets_workspace_user_week_uidx").on(
      t.workspaceId,
      t.userId,
      t.weekStart
    ),
    index("timesheets_workspace_status_week_idx").on(
      t.workspaceId,
      t.status,
      t.weekStart
    ),
    index("timesheets_workspace_user_week_desc_idx").on(
      t.workspaceId,
      t.userId,
      t.weekStart
    ),
  ]
);

/**
 * 7. approval_events — Append-only history log of every submit, withdraw,
 * approve, reject, and reopen action on a timesheet.
 */
export const approvalEvents = pgTable(
  "approval_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    timesheetId: uuid("timesheet_id").notNull(),
    action: approvalActionEnum("action").notNull(),
    fromStatus: timesheetStatusEnum("from_status").notNull(),
    toStatus: timesheetStatusEnum("to_status").notNull(),
    actorUserId: uuid("actor_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    comment: text("comment"),
    totalSeconds: integer("total_seconds").notNull().default(0),
    billableSeconds: integer("billable_seconds").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "approval_events_workspace_timesheet_fk",
      columns: [t.workspaceId, t.timesheetId],
      foreignColumns: [timesheets.workspaceId, timesheets.id],
    }).onDelete("cascade"),
    index("approval_events_timesheet_created_idx").on(t.timesheetId, t.createdAt),
  ]
);

export type Timesheet = typeof timesheets.$inferSelect;
export type NewTimesheet = typeof timesheets.$inferInsert;
export type ApprovalEvent = typeof approvalEvents.$inferSelect;
export type NewApprovalEvent = typeof approvalEvents.$inferInsert;
