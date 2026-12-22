import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { getWeekStartDate } from "@/lib/time";
import {
  getPendingApprovalsCount,
  requireMembership,
  type WorkspaceContext,
} from "@/server/auth";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let ctx: WorkspaceContext;
  try {
    ctx = await requireMembership(slug);
  } catch {
    redirect(`/sign-in?callbackUrl=${encodeURIComponent(`/w/${slug}/timer`)}`);
  }

  const pendingApprovalsCount = await getPendingApprovalsCount(ctx);
  const weekStart = getWeekStartDate();

  return (
    <div className="flex min-h-screen flex-col bg-muted/30 text-foreground md:flex-row">
      <AppSidebar
        slug={ctx.workspaceSlug}
        workspaceName={ctx.workspaceName}
        weekStart={weekStart}
        userName={ctx.name}
        userEmail={ctx.email}
        roles={ctx.roles}
        pendingApprovalsCount={pendingApprovalsCount}
      />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
