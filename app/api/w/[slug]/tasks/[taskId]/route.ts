import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { toggleArchiveTask, updateTask } from "@/server/catalog/service";
import {
  handleApiError,
  parseJsonBody,
  parseUuidParam,
} from "@/server/shared/http";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string; taskId: string }> }
) {
  try {
    const { slug, taskId: rawTaskId } = await context.params;
    const ctx = await requireMembership(slug);
    const taskId = parseUuidParam(rawTaskId, "task ID");
    const body = await parseJsonBody(req);

    if (body.action === "toggleArchive") {
      const expectedVersion =
        typeof body.expectedVersion === "number" ? body.expectedVersion : undefined;
      const task = await toggleArchiveTask(ctx, taskId, expectedVersion);
      return NextResponse.json({ task });
    }

    const task = await updateTask(ctx, { ...body, id: taskId });
    return NextResponse.json({ task });
  } catch (err) {
    return handleApiError(err);
  }
}
