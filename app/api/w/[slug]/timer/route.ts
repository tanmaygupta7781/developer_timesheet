import { requireMembership } from "@/server/auth";
import { apiResponse, readJsonBody } from "@/server/shared/http";
import { startTimer } from "@/server/tracking/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  return apiResponse(async () => {
    const { slug } = await params;
    const ctx = await requireMembership(slug);
    return startTimer(ctx, await readJsonBody(request));
  }, 201);
}
