import { NextResponse } from "next/server";
import { DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";
import { openApiSpec } from "@/lib/openapi";
import { requireMembership } from "@/server/auth";
import { handleApiError } from "@/server/shared/http";

export async function GET() {
  try {
    await requireMembership(DEFAULT_WORKSPACE_SLUG);
    return NextResponse.json(openApiSpec);
  } catch (err) {
    return handleApiError(err);
  }
}
