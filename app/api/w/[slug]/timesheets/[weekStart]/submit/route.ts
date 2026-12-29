import { requireMembership } from "@/server/auth";
import { apiResponse, readJsonBody } from "@/server/shared/http";
import { submitTimesheet } from "@/server/timesheets/submit";

function withWeekStart(body: unknown, weekStart: string): unknown {
  if (!body || typeof body !== "object" || Array.isArray(body)) return body;
  return { ...body, weekStart };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string; weekStart: string }> }
) {
  return apiResponse(async () => {
    const { slug, weekStart } = await params;
    const ctx = await requireMembership(slug);
    return submitTimesheet(ctx, withWeekStart(await readJsonBody(request), weekStart));
  });
}
