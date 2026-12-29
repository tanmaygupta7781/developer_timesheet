import { requireMembership } from "@/server/auth";
import { apiResponse, readJsonBody } from "@/server/shared/http";
import { acknowledgeEntryOverlap } from "@/server/tracking/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string; entryId: string }> }
) {
  return apiResponse(async () => {
    const { slug, entryId } = await params;
    const ctx = await requireMembership(slug);
    const body = await readJsonBody(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return acknowledgeEntryOverlap(ctx, body);
    }
    return acknowledgeEntryOverlap(ctx, { ...body, entryId });
  });
}
