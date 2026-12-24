import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { toggleArchiveProject, updateProject } from "@/server/catalog/service";
import { handleApiError } from "@/server/shared/http";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string; projectId: string }> }
) {
  try {
    const { slug, projectId } = await context.params;
    const ctx = await requireMembership(slug);
    const body = (await req.json()) as Record<string, unknown>;

    if (body.action === "toggleArchive") {
      const project = await toggleArchiveProject(ctx, projectId);
      return NextResponse.json({ project });
    }

    const project = await updateProject(ctx, { ...body, id: projectId });
    return NextResponse.json({ project });
  } catch (err) {
    return handleApiError(err);
  }
}
