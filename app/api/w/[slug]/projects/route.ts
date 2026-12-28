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
