import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { handleApiError } from "@/server/shared/http";
import { setDayOverrides } from "@/server/workspaces/holidays";

export async function PUT(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ctx = await requireMembership(slug);
    const body = await req.json();
    await setDayOverrides(ctx, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
