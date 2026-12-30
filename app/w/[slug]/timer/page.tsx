import { TimerClient } from "@/components/tracking/timer-client";
import { getLocalDateForTimeZone } from "@/lib/time";
import { requireMembership } from "@/server/auth";
import {
  getActiveTimer,
  getTodayEntries,
  getTrackingProjects,
} from "@/server/tracking/service";

export default async function TimerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = await requireMembership(slug);
  const options = await getTrackingProjects(ctx);
  const today = getLocalDateForTimeZone(new Date(), options.timeZone);
  const [timer, todayEntries] = await Promise.all([
    getActiveTimer(ctx),
    getTodayEntries(ctx, today),
  ]);
  const initialData = {
    options,
    today,
    timer: timer
      ? { ...timer, startedAt: timer.startedAt.toISOString() }
      : null,
    entries: todayEntries.entries.map((entry) => ({
      ...entry,
      startAt: entry.startAt?.toISOString() ?? null,
      endAt: entry.endAt?.toISOString() ?? null,
    })),
    totalSeconds: todayEntries.totalSeconds,
    serverNow: new Date().toISOString(),
  };

  return <TimerClient key={slug} slug={slug} initialData={initialData} />;
}
