import { TimerClient } from "@/components/tracking/timer-client";

export default async function TimerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <TimerClient slug={slug} /> ;
}
