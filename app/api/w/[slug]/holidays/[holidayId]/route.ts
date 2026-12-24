import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { handleApiError } from "@/server/shared/http";
import { deleteHoliday } from "@/server/workspaces/holidays";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ slug: string; holidayId: string }> }
) {
  try {
    const { slug, holidayId } = await context.params;
    const ctx = await requireMembership(slug);
    await deleteHoliday(ctx, holidayId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
