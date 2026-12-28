import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { toggleArchiveTask, updateTask } from "@/server/catalog/service";
import { handleApiError } from "@/server/shared/http";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string; taskId: string }> }
) {
  try {
    const { slug, taskId } = await context.params;
    const ctx = await requireMembership(slug);
    const body = (await req.json()) as Record<string, unknown>;

    if (body.action === "toggleArchive") {
      const task = await toggleArchiveTask(ctx, taskId);
      return NextResponse.json({ task });
    }

    const task = await updateTask(ctx, { ...body, id: taskId });
    return NextResponse.json({ task });
  } catch (err) {
    return handleApiError(err);
  }
}
