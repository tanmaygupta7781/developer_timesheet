import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { memberships, users } from "@/db/schema";
import { canManageMembers, type Role } from "@/lib/permissions";
import {
  createMemberSchema,
  resetMemberPasswordSchema,
  updateMemberSchema,
} from "@/lib/schemas";
import type { MemberRow } from "@/lib/types/members";
import type { WorkspaceContext } from "@/server/auth";
import { hashPassword } from "@/server/auth/password";
import { AppError } from "@/server/shared/errors";

export type { MemberRow };

const assertAdmin = (ctx: WorkspaceContext) => {
  if (!canManageMembers(ctx.roles)) {
    throw new AppError("FORBIDDEN", 403, "Only admins can manage workspace members.");
  }
};

const normalizeRoles = (roles: Role[]): Role[] => {
  const set = new Set<Role>(["member", ...roles]);
  return (["member", "manager", "admin"] as const).filter((r) => set.has(r));
};

const assertAnotherActiveAdminExists = async (
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  workspaceId: string,
  excludeMembershipId: string,
  message: string
) => {
  const activeAdmins = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.workspaceId, workspaceId),
        eq(memberships.status, "active"),
        sql`'admin' = ANY(${memberships.roles})`
      )
    )
    .for("update");

  if (!activeAdmins.some((a) => a.id !== excludeMembershipId)) {
    throw new AppError("LAST_ADMIN", 422, message);
  }
};

const assertValidApprover = async (
  workspaceId: string,
  approverMembershipId: string | null
): Promise<string | null> => {
  if (!approverMembershipId) return null;

  const [approver] = await db
    .select({
      id: memberships.id,
      roles: memberships.roles,
      status: memberships.status,
      name: users.name,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        eq(memberships.id, approverMembershipId),
        eq(memberships.workspaceId, workspaceId)
      )
    )
    .limit(1);

  if (
    !approver ||
    approver.status !== "active" ||
    (!approver.roles.includes("manager") && !approver.roles.includes("admin"))
  ) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "Approver must be an active manager or admin."
    );
  }

  return approver.name;
};

/**
 * List all members in the workspace (active first, then alphabetical).
 * Shared helper reusable by Admin Members and Reports filters.
 */
export async function getMembers(ctx: WorkspaceContext): Promise<MemberRow[]> {
  assertAdmin(ctx);
  const rows = await db
    .select({
      membershipId: memberships.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      roles: memberships.roles,
      status: memberships.status,
      approverMembershipId: memberships.approverMembershipId,
      version: memberships.version,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(eq(memberships.workspaceId, ctx.workspaceId), isNull(users.deletedAt))
    )
    .orderBy(asc(memberships.status), asc(users.name));

  const nameByMembership = new Map(rows.map((r) => [r.membershipId, r.name]));

  return rows.map((r) => ({
    membershipId: r.membershipId,
    userId: r.userId,
    name: r.name,
    email: r.email,
    roles: r.roles as Role[],
    status: r.status,
    approverMembershipId: r.approverMembershipId,
    approverName: r.approverMembershipId
      ? (nameByMembership.get(r.approverMembershipId) ?? null)
      : null,
    version: r.version,
  }));
}

export async function createMember(
  ctx: WorkspaceContext,
  rawInput: unknown
): Promise<MemberRow> {
  assertAdmin(ctx);
  const parsed = createMemberSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      parsed.error.issues[0]?.message ?? "Invalid member details."
    );
  }

  const { name, email, roles, approverMembershipId, password } = parsed.data;
  const cleanRoles = normalizeRoles(roles);
  const cleanApproverId = approverMembershipId || null;

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existingUser) {
    throw new AppError(
      "VALIDATION_FAILED",
      409,
      "A user with this email already exists."
    );
  }

  const approverName = await assertValidApprover(
    ctx.workspaceId,
    cleanApproverId
  );

  const passwordHash = await hashPassword(password);

  const created = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email,
        name,
        passwordHash,
        timeZone: "Asia/Kolkata",
      })
      .returning();

    const [membership] = await tx
      .insert(memberships)
      .values({
        workspaceId: ctx.workspaceId,
        userId: user.id,
        roles: cleanRoles,
        approverMembershipId: cleanApproverId,
        status: "active",
      })
      .returning();

    return { user, membership };
  });

  return {
    membershipId: created.membership.id,
    userId: created.user.id,
    name: created.user.name,
    email: created.user.email,
    roles: created.membership.roles as Role[],
    status: created.membership.status,
    approverMembershipId: created.membership.approverMembershipId,
    approverName,
    version: created.membership.version,
  };
}

export async function updateMember(
  ctx: WorkspaceContext,
  rawInput: unknown
): Promise<void> {
  assertAdmin(ctx);
  const parsed = updateMemberSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      parsed.error.issues[0]?.message ?? "Invalid member update."
    );
  }

  const { membershipId, roles, approverMembershipId, expectedVersion } =
    parsed.data;
  const cleanRoles = normalizeRoles(roles);
  const cleanApproverId = approverMembershipId || null;

  if (cleanApproverId === membershipId) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "A member cannot be their own approver."
    );
  }

  await assertValidApprover(ctx.workspaceId, cleanApproverId);

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.id, membershipId),
          eq(memberships.workspaceId, ctx.workspaceId)
        )
      )
      .for("update")
      .limit(1);

    if (!existing) {
      throw new AppError("NOT_FOUND", 404, "Member not found.");
    }

    if (existing.status !== "active") {
      throw new AppError(
        "VALIDATION_FAILED",
        422,
        "Reactivate this member before editing."
      );
    }

    if (
      expectedVersion !== undefined &&
      existing.version !== expectedVersion
    ) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This member was updated by someone else. Please refresh and try again."
      );
    }

    if (existing.roles.includes("admin") && !cleanRoles.includes("admin")) {
      await assertAnotherActiveAdminExists(
        tx,
        ctx.workspaceId,
        membershipId,
        "Cannot remove admin role from the last active admin."
      );
    }

    await tx
      .update(memberships)
      .set({
        roles: cleanRoles,
        approverMembershipId: cleanApproverId,
        version: sql`${memberships.version} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(memberships.id, membershipId),
          eq(memberships.workspaceId, ctx.workspaceId)
        )
      );
  });
}

export async function resetMemberPassword(
  ctx: WorkspaceContext,
  rawInput: unknown
): Promise<void> {
  assertAdmin(ctx);
  const parsed = resetMemberPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      parsed.error.issues[0]?.message ?? "Invalid password."
    );
  }

  const { membershipId, password } = parsed.data;

  const [membership] = await db
    .select({
      id: memberships.id,
      userId: memberships.userId,
      status: memberships.status,
    })
    .from(memberships)
    .where(
      and(
        eq(memberships.id, membershipId),
        eq(memberships.workspaceId, ctx.workspaceId)
      )
    )
    .limit(1);

  if (!membership) {
    throw new AppError("NOT_FOUND", 404, "Member not found.");
  }

  if (membership.status !== "active") {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "Reactivate this member before resetting their password."
    );
  }

  const passwordHash = await hashPassword(password);

  await db
    .update(users)
    .set({
      passwordHash,
      updatedAt: new Date(),
    })
    .where(eq(users.id, membership.userId));
}

export async function toggleMemberStatus(
  ctx: WorkspaceContext,
  membershipId: string,
  expectedVersion?: number
): Promise<"active" | "deactivated"> {
  assertAdmin(ctx);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.id, membershipId),
          eq(memberships.workspaceId, ctx.workspaceId)
        )
      )
      .for("update")
      .limit(1);

    if (!existing) {
      throw new AppError("NOT_FOUND", 404, "Member not found.");
    }

    if (
      expectedVersion !== undefined &&
      existing.version !== expectedVersion
    ) {
      throw new AppError(
        "VERSION_CONFLICT",
        409,
        "This member was updated by someone else. Please refresh and try again."
      );
    }

    const nextStatus = existing.status === "active" ? "deactivated" : "active";

    if (nextStatus === "deactivated") {
      if (existing.userId === ctx.userId) {
        throw new AppError(
          "VALIDATION_FAILED",
          422,
          "You cannot deactivate your own account."
        );
      }

      if (existing.roles.includes("admin")) {
        await assertAnotherActiveAdminExists(
          tx,
          ctx.workspaceId,
          membershipId,
          "Cannot deactivate the last active admin."
        );
      }
    }

    await tx
      .update(memberships)
      .set({
        status: nextStatus,
        deactivatedAt: nextStatus === "deactivated" ? new Date() : null,
        version: sql`${memberships.version} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(memberships.id, membershipId),
          eq(memberships.workspaceId, ctx.workspaceId)
        )
      );

    return nextStatus;
  });
}
