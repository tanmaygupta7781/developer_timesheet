import { DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";
import { requireMembership } from "@/server/auth";
import { apiResponse, readJsonBody } from "@/server/shared/http";
import { stopTimer } from "@/server/tracking/service";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const slug =
      new URL(request.url).searchParams.get("slug") ?? DEFAULT_WORKSPACE_SLUG;
    const ctx = await requireMembership(slug);
    return stopTimer(ctx, await readJsonBody(request));
  });
}
