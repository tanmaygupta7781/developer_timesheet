import { requireMembership } from "@/server/auth";
import { apiResponse, readJsonBody } from "@/server/shared/http";
import { softDeleteEntry, updateEntry } from "@/server/tracking/service";

function includeEntryId(body: unknown, entryId: string): unknown {
  if (!body || typeof body !== "object" || Array.isArray(body)) return body;
  return { ...body, entryId };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slug: string; entryId: string }> }
) {
  return apiResponse(async () => {
    const { slug, entryId } = await params;
    const ctx = await requireMembership(slug);
    return updateEntry(ctx, includeEntryId(await readJsonBody(request), entryId));
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ slug: string; entryId: string }> }
) {
  return apiResponse(async () => {
    const { slug, entryId } = await params;
    const ctx = await requireMembership(slug);
    return softDeleteEntry(ctx, includeEntryId(await readJsonBody(request), entryId));
  });
}
