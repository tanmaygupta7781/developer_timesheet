import "server-only";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { memberships, users } from "@/db/schema";
import { canManageMembers, type Role } from "@/lib/permissions";
import {
  createMemberSchema,
  resetMemberPasswordSchema,
  updateMemberSchema,
} from "@/lib/schemas";
import type { WorkspaceContext } from "@/server/auth";
import { hashPassword } from "@/server/auth/password";
import { AppError } from "@/server/shared/errors";

export interface MemberRow {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  roles: Role[];
  status: "active" | "deactivated";
  approverMembershipId: string | null;
  approverName: string | null;
}

const assertAdmin = (ctx: WorkspaceContext) => {
  if (!canManageMembers(ctx.roles)) {
    throw new AppError("FORBIDDEN", 403, "Only admins can manage workspace members.");
  }
};

const normalizeRoles = (roles: Role[]): Role[] => {
  const set = new Set<Role>(["member", ...roles]);
  return (["member", "manager", "admin"] as const).filter((r) => set.has(r));
};

const countOtherActiveAdmins = async (
  workspaceId: string,
  excludeMembershipId: string
): Promise<number> => {
  const rows = await db
    .select({ id: memberships.id, roles: memberships.roles })
    .from(memberships)
    .where(
      and(
        eq(memberships.workspaceId, workspaceId),
        eq(memberships.status, "active"),
        ne(memberships.id, excludeMembershipId)
      )
    );

  return rows.filter((r) => r.roles.includes("admin")).length;
};

const assertValidApprover = async (
  workspaceId: string,
  approverMembershipId: string | null
) => {
  if (!approverMembershipId) return;

  const [approver] = await db
    .select({
      id: memberships.id,
      roles: memberships.roles,
      status: memberships.status,
    })
    .from(memberships)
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
};

/**
 * List all members in the workspace (active first, then alphabetical).
 * Shared helper reusable by Admin Members and Reports filters.
 */
export async function getMembers(ctx: WorkspaceContext): Promise<MemberRow[]> {
  const rows = await db
    .select({
      membershipId: memberships.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      roles: memberships.roles,
      status: memberships.status,
      approverMembershipId: memberships.approverMembershipId,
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

  await assertValidApprover(ctx.workspaceId, cleanApproverId);

  const passwordHash = hashPassword(password);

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
    approverName: null,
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

  const { membershipId, roles, approverMembershipId } = parsed.data;
  const cleanRoles = normalizeRoles(roles);
  const cleanApproverId = approverMembershipId || null;

  if (cleanApproverId === membershipId) {
    throw new AppError(
      "VALIDATION_FAILED",
      422,
      "A member cannot be their own approver."
    );
  }

  const [existing] = await db
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.id, membershipId),
        eq(memberships.workspaceId, ctx.workspaceId)
      )
    )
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

  await assertValidApprover(ctx.workspaceId, cleanApproverId);

  // Last-admin protection
  if (existing.roles.includes("admin") && !cleanRoles.includes("admin")) {
    const otherAdmins = await countOtherActiveAdmins(ctx.workspaceId, membershipId);
    if (otherAdmins === 0) {
      throw new AppError(
        "LAST_ADMIN",
        422,
        "Cannot remove admin role from the last active admin."
      );
    }
  }

  await db
    .update(memberships)
    .set({
      roles: cleanRoles,
      approverMembershipId: cleanApproverId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(memberships.id, membershipId),
        eq(memberships.workspaceId, ctx.workspaceId)
      )
    );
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

  const { userId, password } = parsed.data;

  const [membership] = await db
    .select({ id: memberships.id, status: memberships.status })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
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

  await db
    .update(users)
    .set({
      passwordHash: hashPassword(password),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

export async function toggleMemberStatus(
  ctx: WorkspaceContext,
  membershipId: string
): Promise<"active" | "deactivated"> {
  assertAdmin(ctx);

  const [existing] = await db
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.id, membershipId),
        eq(memberships.workspaceId, ctx.workspaceId)
      )
    )
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "Member not found.");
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
      const otherAdmins = await countOtherActiveAdmins(
        ctx.workspaceId,
        membershipId
      );
      if (otherAdmins === 0) {
        throw new AppError(
          "LAST_ADMIN",
          422,
          "Cannot deactivate the last active admin."
        );
      }
    }
  }

  await db
    .update(memberships)
    .set({
      status: nextStatus,
      deactivatedAt: nextStatus === "deactivated" ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(memberships.id, membershipId),
        eq(memberships.workspaceId, ctx.workspaceId)
      )
    );

  return nextStatus;
}
