import { requireMembership } from "@/server/auth";
import { getActiveTimerBanner } from "@/server/timesheets/approvals";
import {
  getReportData,
  getReportFilterOptions,
  parseReportFilters,
} from "@/server/reporting/service";
import { ReportsView } from "@/components/reports/reports-view";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await requireMembership(slug);

  const filters = parseReportFilters({
    from: firstParam(sp.from),
    to: firstParam(sp.to),
    preset: firstParam(sp.preset),
    projectId: firstParam(sp.projectId),
    userId: firstParam(sp.userId),
    billable: firstParam(sp.billable),
    status: firstParam(sp.status),
    view: firstParam(sp.view),
    page: firstParam(sp.page),
  });

  const [options, data, activeTimer] = await Promise.all([
    getReportFilterOptions(ctx),
    getReportData(ctx, filters),
    getActiveTimerBanner(ctx),
  ]);

  return (
    <ReportsView
      slug={ctx.workspaceSlug}
      filters={filters}
      options={options}
      data={data}
      activeTimer={activeTimer}
    />
  );
}
