import { redirect } from "next/navigation";
import { MembersClient } from "@/components/members/members-client";
import { canManageMembers } from "@/lib/permissions";
import { requireMembership } from "@/server/auth";

export default async function AdminMembersPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireMembership(slug);

  if (!canManageMembers(ctx.roles)) {
    redirect(`/w/${slug}/timer`);
  }

  return (
    <MembersClient slug={ctx.workspaceSlug} currentUserId={ctx.userId} />
  );
}
