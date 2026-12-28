import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { createProject, getProjectsWithTasks } from "@/server/catalog/service";
import { handleApiError, parseJsonBody } from "@/server/shared/http";
import { getTrackingProjects } from "@/server/tracking/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ctx = await requireMembership(slug);
    const [projects, trackingOptions] = await Promise.all([
      getProjectsWithTasks(ctx),
      getTrackingProjects(ctx),
    ]);

    return NextResponse.json({
      projects,
      trackingProjects: trackingOptions.projects,
      timeZone: trackingOptions.timeZone,
      weekStart: trackingOptions.weekStart,
    });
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
    const project = await createProject(ctx, body);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}