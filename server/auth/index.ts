import "server-only";
import type { Role } from "@/lib/permissions";
import { AppError } from "@/server/shared/errors";

export interface WorkspaceContext {
  userId: string;
  workspaceId: string;
  workspaceSlug: string;
  membershipId: string;
  roles: Role[];
}

/**
 * Auth module placeholder (isolated per Requirements.md Decision D-01).
 *
 * TODO (Auth / DB dev):
 *   1. Wire Auth.js v5 (`next-auth@beta`) with `@auth/drizzle-adapter` once `db/schema/auth.ts` exists.
 *   2. Add GitHub OAuth provider + dev-only credentials provider gated by NODE_ENV !== "production" && AUTH_DEV_LOGIN === "true".
 *   3. Read membership & roles directly from PostgreSQL on every request (BR-20).
 */
export async function requireUser(): Promise<{ id: string; email: string; name: string }> {
  throw new AppError(
    "UNAUTHENTICATED",
    401,
    "Auth is not wired yet. Complete DB schema and Auth.js setup first."
  );
}

export async function requireMembership(slug: string): Promise<WorkspaceContext> {
  void slug;
  throw new AppError(
    "UNAUTHENTICATED",
    401,
    "Membership checks will be enabled after PostgreSQL & Auth.js setup."
  );
}
