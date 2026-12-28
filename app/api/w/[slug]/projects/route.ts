import { NextResponse } from "next/server";
import { requireMembership } from "@/server/auth";
import { createProject, getProjectsWithTasks } from "@/server/catalog/service";
import { handleApiError } from "@/server/shared/http";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ctx = await requireMembership(slug);
    const projects = await getProjectsWithTasks(ctx);
    return NextResponse.json({ projects });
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
    const project = await createProject(ctx, body);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
import { requireMembership } from "@/server/auth";
import { apiResponse } from "@/server/shared/http";
import { getTrackingProjects } from "@/server/tracking/service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  return apiResponse(async () => {
    const { slug } = await params;
    const ctx = await requireMembership(slug);
    return getTrackingProjects(ctx);
  });
}
