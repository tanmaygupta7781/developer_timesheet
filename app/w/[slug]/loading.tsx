export default function WorkspaceLoading() {
  return (
    <div className="w-full p-4 sm:p-6 space-y-5 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-44 rounded-md bg-muted" />
          <div className="h-3.5 w-72 rounded-md bg-muted" />
        </div>
        <div className="h-8 w-28 rounded-md bg-muted" />
      </div>
      <div className="h-9 w-48 rounded-lg bg-muted" />
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="h-9 w-full rounded-md bg-muted" />
        <div className="h-11 w-full rounded-md bg-muted/70" />
        <div className="h-11 w-full rounded-md bg-muted/70" />
        <div className="h-11 w-full rounded-md bg-muted/70" />
      </div>
    </div>
  );
}
