import { AppSidebar } from "@/components/layout/app-sidebar";
import { getWeekStartDate } from "@/lib/time";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const weekStart = getWeekStartDate();

  return (
    <div className="flex min-h-screen flex-col bg-muted/30 text-foreground md:flex-row">
      <AppSidebar slug={slug} weekStart={weekStart} pendingApprovalsCount={2} />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}

