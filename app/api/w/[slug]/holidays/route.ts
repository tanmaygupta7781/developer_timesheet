import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { handleApiError } from "@/server/shared/http";
import {
  addHoliday,
  getDayOverrides,
  getHolidays,
} from "@/server/workspaces/holidays";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ctx = await requireMembership(slug);
    const [holidays, overrides] = await Promise.all([
      getHolidays(ctx),
      getDayOverrides(ctx),
    ]);
    return NextResponse.json({ holidays, overrides });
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
    const body = await req.json();
    const holiday = await addHoliday(ctx, body);
    return NextResponse.json({ holiday }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
