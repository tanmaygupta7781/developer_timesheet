import { formatDateDDMMYYYY } from "@/lib/time";

export default async function TimesheetWeekPage({
  params,
}: {
  params: Promise<{ slug: string; weekStart: string }>;
}) {
  const { slug, weekStart } = await params;
  return (
    <div className="p-6 space-y-2">
      <h1 className="text-xl font-semibold">My Week</h1>
      <p className="text-sm text-muted-foreground">
        Workspace: <code className="font-mono">{slug}</code> · Week starting{" "}
        <code className="font-mono">{formatDateDDMMYYYY(weekStart)}</code> — build weekly summary, timed entry list, and Submit/Withdraw here.
      </p>
    </div>
  );
}
