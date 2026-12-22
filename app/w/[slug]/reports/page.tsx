export default async function ReportsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <div className="p-6 space-y-2">
      <h1 className="text-xl font-semibold">Reports &amp; CSV Export</h1>
      <p className="text-sm text-muted-foreground">
        Workspace: <code className="font-mono">{slug}</code> — build filters, Summary / Detailed tabs, and safe CSV download here.
      </p>
    </div>
  );
}
