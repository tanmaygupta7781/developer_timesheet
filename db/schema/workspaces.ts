import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";

export const overlapPolicyEnum = pgEnum("overlap_policy", ["reject", "flag"]);
export const membershipStatusEnum = pgEnum("membership_status", [
  "active",
  "deactivated",
]);

/**
 * 2. workspaces — Single company row for now (slug = "andortech"),
 * while keeping multi-workspace support ready for the future.
 */
export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    timeZone: text("time_zone").notNull().default("Asia/Kolkata"),
    weekStart: smallint("week_start").notNull().default(1), // 1 = Monday ... 7 = Sunday
    approvalsRequired: boolean("approvals_required").notNull().default(true),
    overlapPolicy: overlapPolicyEnum("overlap_policy").notNull().default("reject"),
    maxTimerHours: smallint("max_timer_hours").notNull().default(10),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("workspaces_week_start_valid", sql`${t.weekStart} BETWEEN 1 AND 7`),
    check("workspaces_max_timer_hours_valid", sql`${t.maxTimerHours} BETWEEN 1 AND 24`),
  ]
);

/**
 * 3. memberships — Links a User to a Workspace with stacked roles
 * (e.g. ["member"], ["member", "manager"], ["member", "manager", "admin"]),
 * their assigned approver, and active/deactivated status.
 */
export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roles: text("roles")
      .array()
      .notNull()
      .default(sql`ARRAY['member']::text[]`),
    approverMembershipId: uuid("approver_membership_id"),
    status: membershipStatusEnum("status").notNull().default("active"),
    deactivatedAt: timestamp("deactivated_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("memberships_workspace_id_user_id_uidx").on(t.workspaceId, t.userId),
    unique("memberships_workspace_id_id_uidx").on(t.workspaceId, t.id),
    foreignKey({
      name: "memberships_approver_fk",
      columns: [t.workspaceId, t.approverMembershipId],
      foreignColumns: [t.workspaceId, t.id],
    }),
    check(
      "memberships_roles_valid",
      sql`${t.roles} <@ ARRAY['member','manager','admin']::text[] AND 'member' = ANY(${t.roles})`
    ),
    check(
      "memberships_no_self_approver",
      sql`${t.approverMembershipId} IS NULL OR ${t.approverMembershipId} <> ${t.id}`
    ),
    index("memberships_active_user_idx")
      .on(t.userId)
      .where(sql`${t.status} = 'active'`),
  ]
);

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;
export type Membership = typeof memberships.$inferSelect;
export type NewMembership = typeof memberships.$inferInsert;
