export default async function TimerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <div className="p-6 space-y-2">
      <h1 className="text-xl font-semibold">Today / Live Timer</h1>
      <p className="text-sm text-muted-foreground">
        Workspace: <code className="font-mono">{slug}</code> — build the live timer bar, today&apos;s entries list, and manual entry modal here.
      </p>
    </div>
  );
}
