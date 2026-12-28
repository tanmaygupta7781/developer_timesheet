import { TimesheetClient } from "@/components/tracking/timesheet-client";

export default async function TimesheetWeekPage({
  params,
}: {
  params: Promise<{ slug: string; weekStart: string }>;
}) {
  const { slug, weekStart } = await params;
  return <TimesheetClient slug={slug} weekStart={weekStart} />;
}
