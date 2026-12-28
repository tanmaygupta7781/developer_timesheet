import "server-only";
import { cache } from "react";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { and, count, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { memberships, timesheets, users, workspaces } from "@/db/schema";
import { DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";
import type { Role } from "@/lib/permissions";
import { AppError } from "@/server/shared/errors";
import {
  clearLoginAttempts,
  isLoginRateLimited,
  recordFailedLogin,
} from "@/server/shared/rate-limit";
import { verifyPassword } from "./password";

export interface WorkspaceContext {
  userId: string;
  email: string;
  name: string;
  workspaceId: string;
  workspaceSlug: string;
  workspaceName: string;
  membershipId: string;
  roles: Role[];
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  },
  pages: {
    signIn: "/sign-in",
  },
  trustHost: true,
  providers: [
    Credentials({
      name: "Email and Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;

        if (await isLoginRateLimited(email)) {
          return null;
        }

        const [user] = await db
          .select({
            id: users.id,
            email: users.email,
            name: users.name,
            passwordHash: users.passwordHash,
            deletedAt: users.deletedAt,
          })
          .from(users)
          .where(eq(users.email, email))
          .limit(1);

        if (!user || user.deletedAt !== null) {
          await recordFailedLogin(email);
          return null;
        }
        if (!(await verifyPassword(password, user.passwordHash))) {
          await recordFailedLogin(email);
          return null;
        }

        // Require an active membership in the default workspace to sign in.
        const [activeMembership] = await db
          .select({ id: memberships.id })
          .from(memberships)
          .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceId))
          .where(
            and(
              eq(workspaces.slug, DEFAULT_WORKSPACE_SLUG),
              eq(memberships.userId, user.id),
              eq(memberships.status, "active")
            )
          )
          .limit(1);

        if (!activeMembership) {
          await recordFailedLogin(email);
          return null;
        }

        await clearLoginAttempts(email);

        return {
          id: user.id,
          email: user.email,
          name: user.name,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        token.sub = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
});

/**
 * Verify session exists and return basic user identity.
 * Always use `requireMembership(slug)` inside workspace pages/actions for fresh DB roles.
 */
export const requireUser = cache(async (): Promise<{
  id: string;
  email: string;
  name: string;
}> => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new AppError("UNAUTHENTICATED", 401, "Please sign in to continue.");
  }

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      deletedAt: users.deletedAt,
    })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);

  if (!user) {
    throw new AppError("UNAUTHENTICATED", 401, "Session is no longer valid.");
  }

  return { id: user.id, email: user.email, name: user.name };
});

/**
 * Load fresh workspace membership & roles from PostgreSQL on every request (BR-20).
 * Blocks deactivated members immediately. Cached per-request via React cache().
 */
export const requireMembership = cache(
  async (slug: string): Promise<WorkspaceContext> => {
    const user = await requireUser();

    const [row] = await db
      .select({
        workspaceId: workspaces.id,
        workspaceSlug: workspaces.slug,
        workspaceName: workspaces.name,
        membershipId: memberships.id,
        roles: memberships.roles,
        status: memberships.status,
      })
      .from(memberships)
      .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceId))
      .where(and(eq(workspaces.slug, slug), eq(memberships.userId, user.id)))
      .limit(1);

    if (!row || row.status !== "active") {
      throw new AppError("FORBIDDEN", 403, "You do not have access to this workspace.");
    }

    return {
      userId: user.id,
      email: user.email,
      name: user.name,
      workspaceId: row.workspaceId,
      workspaceSlug: row.workspaceSlug,
      workspaceName: row.workspaceName,
      membershipId: row.membershipId,
      roles: row.roles as Role[],
    };
  }
);

/**
 * Count submitted timesheets pending review for the sidebar badge.
 * Returns 0 for members who cannot approve timesheets.
 */
export async function getPendingApprovalsCount(ctx: WorkspaceContext): Promise<number> {
  const isAdmin = ctx.roles.includes("admin");
  const isManager = ctx.roles.includes("manager");
  if (!isAdmin && !isManager) return 0;

  if (isAdmin) {
    const [res] = await db
      .select({ value: count() })
      .from(timesheets)
      .where(
        and(
          eq(timesheets.workspaceId, ctx.workspaceId),
          eq(timesheets.status, "submitted")
        )
      );
    return res?.value ?? 0;
  }

  // Manager sees only direct reports where approverMembershipId === ctx.membershipId
  const [res] = await db
    .select({ value: count() })
    .from(timesheets)
    .innerJoin(
      memberships,
      and(
        eq(memberships.workspaceId, timesheets.workspaceId),
        eq(memberships.userId, timesheets.userId)
      )
    )
    .where(
      and(
        eq(timesheets.workspaceId, ctx.workspaceId),
        eq(timesheets.status, "submitted"),
        eq(memberships.approverMembershipId, ctx.membershipId),
        eq(memberships.status, "active")
      )
    );

  return res?.value ?? 0;
}
