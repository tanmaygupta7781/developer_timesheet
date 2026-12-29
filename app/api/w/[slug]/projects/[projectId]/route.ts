import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { toggleArchiveProject, updateProject } from "@/server/catalog/service";
import {
  handleApiError,
  parseJsonBody,
  parseUuidParam,
} from "@/server/shared/http";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string; projectId: string }> }
) {
  try {
    const { slug, projectId: rawProjectId } = await context.params;
    const ctx = await requireMembership(slug);
    const projectId = parseUuidParam(rawProjectId, "project ID");
    const body = await parseJsonBody(req);

    if (body.action === "toggleArchive") {
      const expectedVersion =
        typeof body.expectedVersion === "number" ? body.expectedVersion : undefined;
      const project = await toggleArchiveProject(ctx, projectId, expectedVersion);
      return NextResponse.json({ project });
    }

    const project = await updateProject(ctx, { ...body, id: projectId });
    return NextResponse.json({ project });
  } catch (err) {
    return handleApiError(err);
  }
}
