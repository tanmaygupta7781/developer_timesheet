import { DEFAULT_WORKSPACE_SLUG } from "@/lib/constants";
import { requireMembership } from "@/server/auth";
import { getActiveTimer, updateActiveTimer, discardTimer } from "@/server/tracking/service";
import { apiResponse, readJsonBody } from "@/server/shared/http";

function getSlug(request: Request) {
  return new URL(request.url).searchParams.get("slug") ?? DEFAULT_WORKSPACE_SLUG;
}

export async function GET(request: Request) {
  return apiResponse(async () => {
    const ctx = await requireMembership(getSlug(request));
    const timer = await getActiveTimer(ctx);
    return {
      timer,
      serverNow: new Date().toISOString(),
    };
  });
}

export async function PATCH(request: Request) {
  return apiResponse(async () => {
    const ctx = await requireMembership(getSlug(request));
    return updateActiveTimer(ctx, await readJsonBody(request));
  });
}

export async function DELETE(request: Request) {
  return apiResponse(async () => {
    const ctx = await requireMembership(getSlug(request));
    return discardTimer(ctx, await readJsonBody(request));
  });
}
