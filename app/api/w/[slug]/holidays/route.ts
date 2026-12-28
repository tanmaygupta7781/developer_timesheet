import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { handleApiError, parseJsonBody } from "@/server/shared/http";
import { addHoliday, getHolidays } from "@/server/workspaces/holidays";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ctx = await requireMembership(slug);
    const holidays = await getHolidays(ctx);
    return NextResponse.json({ holidays });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ctx = await requireMembership(slug);
    const body = await parseJsonBody(req);
    const holiday = await addHoliday(ctx, body);
    return NextResponse.json({ holiday }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
