import { requireMembership } from "@/server/auth";
import { apiResponse, readJsonBody } from "@/server/shared/http";
import { createManualEntry, getTodayEntries } from "@/server/tracking/service";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  return apiResponse(async () => {
    const { slug } = await params;
    const ctx = await requireMembership(slug);
    const localDate = new URL(request.url).searchParams.get("date");
    return getTodayEntries(ctx, localDate);
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  return apiResponse(async () => {
    const { slug } = await params;
    const ctx = await requireMembership(slug);
    return createManualEntry(ctx, await readJsonBody(request));
  }, 201);
}
