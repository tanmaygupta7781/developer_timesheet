import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { handleApiError, parseUuidParam } from "@/server/shared/http";
import { deleteHoliday } from "@/server/workspaces/holidays";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ slug: string; holidayId: string }> }
) {
  try {
    const { slug, holidayId: rawHolidayId } = await context.params;
    const ctx = await requireMembership(slug);
    const holidayId = parseUuidParam(rawHolidayId, "holiday ID");
    await deleteHoliday(ctx, holidayId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
