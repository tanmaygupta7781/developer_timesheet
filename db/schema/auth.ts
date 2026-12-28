import { integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const hourFormatEnum = pgEnum("hour_format", ["hhmm", "decimal"]);

/**
 * 1. users — Login identity for Email + Password authentication.
 * Passwords are stored ONLY as scrypt hashes (`salt:hash`) via server/auth/password.ts.
 * `passwordHash` stays nullable so OAuth providers (Google/GitHub) can be added later.
 */
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  name: text("name").notNull(),
  image: text("image"),
  timeZone: text("time_zone").notNull().default("UTC"),
  hourFormat: hourFormatEnum("hour_format").notNull().default("hhmm"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

/**
 * Shared PostgreSQL-backed login rate-limit state (serverless / Vercel safe).
 */
export const loginAttempts = pgTable("login_attempts", {
  email: text("email").primaryKey(),
  attempts: integer("attempts").notNull().default(0),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
