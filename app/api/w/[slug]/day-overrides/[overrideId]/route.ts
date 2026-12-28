import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { handleApiError } from "@/server/shared/http";
import { revokeDayOverride } from "@/server/workspaces/holidays";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ slug: string; overrideId: string }> }
) {
  try {
    const { slug, overrideId } = await context.params;
    const ctx = await requireMembership(slug);
    await revokeDayOverride(ctx, overrideId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
