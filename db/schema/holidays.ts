import {
  date,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { workspaces } from "./workspaces";

/**
 * 10. holidays — Company public holidays (default locked for everyone).
 * Weekends (Sat/Sun) are detected in code via `isWeekend()` — no need to insert 104 rows/year.
 */
export const holidays = pgTable(
  "holidays",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    holidayDate: date("holiday_date", { mode: "string" }).notNull(), // YYYY-MM-DD
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("holidays_workspace_date_uidx").on(t.workspaceId, t.holidayDate),
    index("holidays_workspace_date_idx").on(t.workspaceId, t.holidayDate),
  ]
);

/**
 * 11. day_entry_overrides — Per-employee unlock rows created by Admin.
 * Lets a specific user log time on a public holiday OR any Saturday/Sunday.
 */
export const dayEntryOverrides = pgTable(
  "day_entry_overrides",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    overrideDate: date("override_date", { mode: "string" }).notNull(), // YYYY-MM-DD
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    allowedBy: uuid("allowed_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("day_entry_overrides_workspace_date_user_uidx").on(
      t.workspaceId,
      t.overrideDate,
      t.userId
    ),
    index("day_entry_overrides_workspace_date_idx").on(
      t.workspaceId,
      t.overrideDate
    ),
    index("day_entry_overrides_user_date_idx").on(t.userId, t.overrideDate),
  ]
);

export type Holiday = typeof holidays.$inferSelect;
export type NewHoliday = typeof holidays.$inferInsert;
export type DayEntryOverride = typeof dayEntryOverrides.$inferSelect;
export type NewDayEntryOverride = typeof dayEntryOverrides.$inferInsert;
