import { redirect } from "next/navigation";
import { MembersClient } from "@/components/members/members-client";
import { canManageMembers } from "@/lib/permissions";
import { requireMembership } from "@/server/auth";
import { getMembers } from "@/server/workspaces/service";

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

  const initialMembers = await getMembers(ctx);

  return (
    <MembersClient
      slug={ctx.workspaceSlug}
      currentUserId={ctx.userId}
      initialMembers={initialMembers}
    />
  );
}
