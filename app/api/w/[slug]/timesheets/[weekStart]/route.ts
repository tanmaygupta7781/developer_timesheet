import { requireMembership } from "@/server/auth";
import { apiResponse } from "@/server/shared/http";
import { getWeekTimesheet } from "@/server/timesheets/submit";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; weekStart: string }> }
) {
  return apiResponse(async () => {
    const { slug, weekStart } = await params;
    const ctx = await requireMembership(slug);
    return getWeekTimesheet(ctx, weekStart);
  });
}
