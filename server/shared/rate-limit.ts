import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 10;

export async function isLoginRateLimited(email: string): Promise<boolean> {
  const now = new Date();
  const [row] = await db
    .select({
      attempts: loginAttempts.attempts,
      resetAt: loginAttempts.resetAt,
    })
    .from(loginAttempts)
    .where(eq(loginAttempts.email, email))
    .limit(1);

  if (!row) return false;
  if (row.resetAt <= now) {
    await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
    return false;
  }

  return row.attempts >= MAX_ATTEMPTS;
}

export async function recordFailedLogin(email: string): Promise<void> {
  const now = new Date();
  const nextResetAt = new Date(now.getTime() + WINDOW_MS);

  await db
    .insert(loginAttempts)
    .values({
      email,
      attempts: 1,
      resetAt: nextResetAt,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: loginAttempts.email,
      set: {
        attempts: sql`CASE WHEN ${loginAttempts.resetAt} <= ${now} THEN 1 ELSE ${loginAttempts.attempts} + 1 END`,
        resetAt: sql`CASE WHEN ${loginAttempts.resetAt} <= ${now} THEN ${nextResetAt} ELSE ${loginAttempts.resetAt} END`,
        updatedAt: now,
      },
    });
}

export async function clearLoginAttempts(email: string): Promise<void> {
  await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
}
