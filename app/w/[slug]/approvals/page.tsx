import { redirect } from "next/navigation";
import { canApproveTimesheets } from "@/lib/permissions";
import { requireMembership } from "@/server/auth";
import {
  getActiveTimerBanner,
  getApprovalsOverview,
} from "@/server/timesheets/approvals";
import { ApprovalsView } from "@/components/approvals/approvals-view";

export default async function ApprovalsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireMembership(slug);

  if (!canApproveTimesheets(ctx.roles)) {
    redirect(`/w/${slug}/timer`);
  }

  const [overview, activeTimer] = await Promise.all([
    getApprovalsOverview(ctx),
    getActiveTimerBanner(ctx),
  ]);

  return (
    <ApprovalsView
      slug={ctx.workspaceSlug}
      overview={overview}
      activeTimer={activeTimer}
    />
  );
}
