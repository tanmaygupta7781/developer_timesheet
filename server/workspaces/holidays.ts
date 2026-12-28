import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  dayEntryOverrides,
  holidays,
  memberships,
  users,
  type Holiday,
} from "@/db/schema";
import { canManageMembers } from "@/lib/permissions";
import { createHolidaySchema, setDayOverridesSchema } from "@/lib/schemas";
import { isWeekend } from "@/lib/time";
import type { WorkspaceContext } from "@/server/auth";
import { isUniqueViolation } from "@/server/shared/db-errors";
import { AppError } from "@/server/shared/errors";

export interface DayOverrideRow {
  id: string;
  overrideDate: string;
  userId: string;
  userName: string;
  userEmail: string;
  allowedByName: string;
  reason: string | null;
}

const assertAdmin = (ctx: WorkspaceContext) => {
  if (!canManageMembers(ctx.roles)) {
    throw new AppError(
      "FORBIDDEN",
      403,
      "Only admins can manage holidays and overrides."
    );
  }
};

export async function getHolidays(ctx: WorkspaceContext): Promise<Holiday[]> {
  return db
    .select()
    .from(holidays)
    .where(eq(holidays.workspaceId, ctx.workspaceId))
    .orderBy(asc(holidays.holidayDate));
}

export async function addHoliday(
  ctx: WorkspaceContext,
  rawInput: unknown
): Promise<Holiday> {
  assertAdmin(ctx);
  const parsed = createHolidaySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      parsed.error.issues[0]?.message ?? "Invalid holiday details."
    );
  }

  try {
    const [created] = await db
      .insert(holidays)
      .values({
        workspaceId: ctx.workspaceId,
        holidayDate: parsed.data.holidayDate,
        name: parsed.data.name,
      })
      .returning();
    return created;
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(
        "VALIDATION_FAILED",
        409,
        "A holiday already exists on this date."
      );
    }
    throw err;
  }
}

export async function deleteHoliday(
  ctx: WorkspaceContext,
  holidayId: string
): Promise<void> {
  assertAdmin(ctx);

  const deleted = await db
    .delete(holidays)
    .where(
      and(eq(holidays.id, holidayId), eq(holidays.workspaceId, ctx.workspaceId))
    )
    .returning({ id: holidays.id });

  if (deleted.length === 0) {
    throw new AppError("NOT_FOUND", 404, "Holiday not found.");
  }
}

export async function getDayOverrides(
  ctx: WorkspaceContext
): Promise<DayOverrideRow[]> {
  assertAdmin(ctx);
  const rows = await db
    .select({
      id: dayEntryOverrides.id,
      overrideDate: dayEntryOverrides.overrideDate,
      userId: dayEntryOverrides.userId,
      allowedBy: dayEntryOverrides.allowedBy,
      reason: dayEntryOverrides.reason,
    })
    .from(dayEntryOverrides)
    .where(eq(dayEntryOverrides.workspaceId, ctx.workspaceId))
    .orderBy(desc(dayEntryOverrides.overrideDate));

  if (rows.length === 0) return [];

  const relevantUserIds = Array.from(
    new Set(rows.flatMap((r) => [r.userId, r.allowedBy]))
  );
  const matchedUsers = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(inArray(users.id, relevantUserIds));
  const userMap = new Map(matchedUsers.map((u) => [u.id, u]));

  return rows.map((r) => {
    const target = userMap.get(r.userId);
    const admin = userMap.get(r.allowedBy);
    return {
      id: r.id,
      overrideDate: r.overrideDate,
      userId: r.userId,
      userName: target?.name ?? "Unknown",
      userEmail: target?.email ?? "",
      allowedByName: admin?.name ?? "Admin",
      reason: r.reason,
    };
  });
}

export async function setDayOverrides(
  ctx: WorkspaceContext,
  rawInput: unknown
): Promise<void> {
  assertAdmin(ctx);
  const parsed = setDayOverridesSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      parsed.error.issues[0]?.message ?? "Invalid override details."
    );
  }

  const { overrideDate, userIds, reason } = parsed.data;
  const uniqueUserIds = Array.from(new Set(userIds));

  if (!isWeekend(overrideDate)) {
    const [holiday] = await db
      .select({ id: holidays.id })
      .from(holidays)
      .where(
        and(
          eq(holidays.workspaceId, ctx.workspaceId),
          eq(holidays.holidayDate, overrideDate)
        )
      )
      .limit(1);

    if (!holiday) {
      throw new AppError(
        "VALIDATION_FAILED",
        422,
        "This date is already an open workday (not a weekend or public holiday)."
      );
    }
  }

  if (uniqueUserIds.length === 0) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "Select at least one employee to unlock this date."
    );
  }

  const activeMembers = await db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(
      and(
        eq(memberships.workspaceId, ctx.workspaceId),
        eq(memberships.status, "active"),
        inArray(memberships.userId, uniqueUserIds)
      )
    );

  if (activeMembers.length !== uniqueUserIds.length) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "One or more selected employees are not active members of this workspace."
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(dayEntryOverrides)
      .where(
        and(
          eq(dayEntryOverrides.workspaceId, ctx.workspaceId),
          eq(dayEntryOverrides.overrideDate, overrideDate)
        )
      );

    await tx.insert(dayEntryOverrides).values(
      uniqueUserIds.map((userId) => ({
        workspaceId: ctx.workspaceId,
        overrideDate,
        userId,
        allowedBy: ctx.userId,
        reason: reason || null,
      }))
    );
  });
}

export async function revokeDayOverride(
  ctx: WorkspaceContext,
  overrideId: string
): Promise<void> {
  assertAdmin(ctx);

  const deleted = await db
    .delete(dayEntryOverrides)
    .where(
      and(
        eq(dayEntryOverrides.id, overrideId),
        eq(dayEntryOverrides.workspaceId, ctx.workspaceId)
      )
    )
    .returning({ id: dayEntryOverrides.id });

  if (deleted.length === 0) {
    throw new AppError("NOT_FOUND", 404, "Override not found.");
  }
}
