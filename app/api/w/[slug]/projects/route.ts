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
