import { ProjectsClient } from "@/components/projects/projects-client";
import { canManageProjects } from "@/lib/permissions";
import { requireMembership } from "@/server/auth";

export default async function ProjectsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireMembership(slug);
  const canEdit = canManageProjects(ctx.roles);

  return <ProjectsClient slug={ctx.workspaceSlug} canEdit={canEdit} />;
}
