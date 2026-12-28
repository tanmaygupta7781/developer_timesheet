import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { handleApiError, parseJsonBody } from "@/server/shared/http";
import { getDayOverrides, setDayOverrides } from "@/server/workspaces/holidays";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ctx = await requireMembership(slug);
    const overrides = await getDayOverrides(ctx);
    return NextResponse.json({ overrides });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ctx = await requireMembership(slug);
    const body = await parseJsonBody(req);
    await setDayOverrides(ctx, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
