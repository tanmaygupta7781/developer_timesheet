import { ProjectsClient } from "@/components/projects/projects-client";
import { canManageProjects } from "@/lib/permissions";
import { requireMembership } from "@/server/auth";
import { getProjectsWithTasks } from "@/server/catalog/service";

export default async function ProjectsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireMembership(slug);
  const [canEdit, initialProjects] = [
    canManageProjects(ctx.roles),
    await getProjectsWithTasks(ctx),
  ];

  return (
    <ProjectsClient
      slug={ctx.workspaceSlug}
      canEdit={canEdit}
      initialProjects={initialProjects}
    />
  );
}
