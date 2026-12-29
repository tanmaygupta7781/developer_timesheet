import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import {
  handleApiError,
  parseJsonBody,
  parseUuidParam,
} from "@/server/shared/http";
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
    const { slug, membershipId: rawMembershipId } = await context.params;
    const ctx = await requireMembership(slug);
    const membershipId = parseUuidParam(rawMembershipId, "membership ID");
    const body = await parseJsonBody(req);

    if (body.action === "toggleStatus") {
      const expectedVersion =
        typeof body.expectedVersion === "number" ? body.expectedVersion : undefined;
      const status = await toggleMemberStatus(ctx, membershipId, expectedVersion);
      return NextResponse.json({ status });
    }

    if (body.action === "resetPassword") {
      await resetMemberPassword(ctx, {
        membershipId,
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
