export default async function ApprovalsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <div className="p-6 space-y-2">
      <h1 className="text-xl font-semibold">Approvals</h1>
      <p className="text-sm text-muted-foreground">
        Workspace: <code className="font-mono">{slug}</code> — build Pending / Approved / Rejected tabs, Review modal, and Reopen button here.
      </p>
    </div>
  );
}
