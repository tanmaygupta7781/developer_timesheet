import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { handleApiError } from "@/server/shared/http";
import {
  resetMemberPassword,
  toggleMemberStatus,
  updateMember,
} from "@/server/workspaces/service";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string; membershipId: string }> }
) {
  try {
    const { slug, membershipId } = await context.params;
    const ctx = await requireMembership(slug);
    const body = (await req.json()) as Record<string, unknown>;

    if (body.action === "toggleStatus") {
      const status = await toggleMemberStatus(ctx, membershipId);
      return NextResponse.json({ status });
    }

    if (body.action === "resetPassword") {
      await resetMemberPassword(ctx, {
        userId: body.userId,
        password: body.password,
      });
      return NextResponse.json({ ok: true });
    }

    await updateMember(ctx, { ...body, membershipId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
