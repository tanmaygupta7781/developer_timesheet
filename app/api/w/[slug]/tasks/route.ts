import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { createTask } from "@/server/catalog/service";
import { handleApiError, parseJsonBody } from "@/server/shared/http";

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ctx = await requireMembership(slug);
    const body = await parseJsonBody(req);
    const task = await createTask(ctx, body);
    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
