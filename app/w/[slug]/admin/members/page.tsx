export default async function AdminMembersPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <div className="p-6 space-y-2">
      <h1 className="text-xl font-semibold">Members &amp; Roles</h1>
      <p className="text-sm text-muted-foreground">
        Workspace: <code className="font-mono">{slug}</code> — build member list, role assignment, approver picker, and deactivate toggle here.
      </p>
    </div>
  );
}
