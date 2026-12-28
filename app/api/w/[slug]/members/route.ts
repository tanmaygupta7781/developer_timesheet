import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { handleApiError, parseJsonBody } from "@/server/shared/http";
import { createMember, getMembers } from "@/server/workspaces/service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ctx = await requireMembership(slug);
    const members = await getMembers(ctx);
    return NextResponse.json({ members });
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
    const member = await createMember(ctx, body);
    return NextResponse.json({ member }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
