import { TimesheetClient } from "@/components/tracking/timesheet-client";
import { requireMembership } from "@/server/auth";
import { getTrackingProjects } from "@/server/tracking/service";
import { getWeekTimesheet } from "@/server/timesheets/submit";

export default async function TimesheetWeekPage({
  params,
}: {
  params: Promise<{ slug: string; weekStart: string }>;
}) {
  const { slug, weekStart } = await params;
  const ctx = await requireMembership(slug);
  const [timesheet, trackingOptions] = await Promise.all([
    getWeekTimesheet(ctx, weekStart),
    getTrackingProjects(ctx),
  ]);
  const initialData = {
    ...timesheet,
    timesheet: {
      id: timesheet.timesheet.id,
      weekStart: timesheet.timesheet.weekStart,
      status: timesheet.timesheet.status,
      version: timesheet.timesheet.version,
      decisionComment: timesheet.timesheet.decisionComment,
      submittedAt: timesheet.timesheet.submittedAt?.toISOString() ?? null,
    },
    entries: timesheet.entries.map((entry) => ({
      ...entry,
      startAt: entry.startAt?.toISOString() ?? null,
      endAt: entry.endAt?.toISOString() ?? null,
    })),
    approvalHistory: timesheet.approvalHistory.map((event) => ({
      ...event,
      createdAt: event.createdAt.toISOString(),
    })),
  };

  return (
    <TimesheetClient
      key={`${slug}-${weekStart}`}
      slug={slug}
      weekStart={weekStart}
      initialData={initialData}
      timeZone={trackingOptions.timeZone}
    />
  );
}
