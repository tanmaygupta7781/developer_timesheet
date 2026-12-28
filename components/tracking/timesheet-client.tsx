"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  History,
  Pencil,
  Send,
  Timer,
  Trash2,
  Undo2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  apiFetch,
  formatDuration,
  formatTime,
  TimeEntry,
} from "./api-client";

type TimesheetStatus = "open" | "submitted" | "approved" | "rejected";

interface ApprovalEvent {
  id: string;
  action: string;
  fromStatus: TimesheetStatus;
  toStatus: TimesheetStatus;
  actorUserId: string;
  comment: string | null;
  totalSeconds: number;
  billableSeconds: number;
  createdAt: string;
}

interface WeeklyData {
  timesheet: {
    id: string;
    weekStart: string;
    status: TimesheetStatus;
    version: number;
    decisionComment: string | null;
    submittedAt: string | null;
  };
  days: Array<{
    localDate: string;
    label: string;
    isWeekend: boolean;
    holidayName: string | null;
    isUnlocked: boolean;
    totalSeconds: number;
  }>;
  summary: Array<{
    projectId: string;
    projectName: string;
    taskId: string | null;
    taskName: string | null;
    secondsByDate: Record<string, number>;
    rowTotalSeconds: number;
  }>;
  entries: TimeEntry[];
  totals: {
    secondsByDate: Record<string, number>;
    totalSeconds: number;
    billableSeconds: number;
  };
  approvalHistory: ApprovalEvent[];
}

function shiftWeek(weekStart: string, days: number) {
  const date = new Date(`${weekStart}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatWeekDate(date: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`));
}

export function TimesheetClient({
  slug,
  weekStart,
}: {
  slug: string;
  weekStart: string;
}) {
  const [data, setData] = useState<WeeklyData | null>(null);
  const [timeZone, setTimeZone] = useState("UTC");
  const [editingEntry, setEditingEntry] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editBillable, setEditBillable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const result = await apiFetch<WeeklyData>(
      `/api/w/${encodeURIComponent(slug)}/timesheets/${encodeURIComponent(weekStart)}`,
      { signal }
    );
    setData(result);
    setError("");
    const timerOptions = await apiFetch<{ timeZone: string }>(
      `/api/w/${encodeURIComponent(slug)}/projects`,
      { signal }
    );
    setTimeZone(timerOptions.timeZone);
  }, [slug, weekStart]);

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    const request = window.setTimeout(() => {
      void load(controller.signal)
        .catch((cause: unknown) => {
          if (mounted) setError(cause instanceof Error ? cause.message : "Could not load timesheet.");
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
    }, 0);
    return () => {
      mounted = false;
      window.clearTimeout(request);
      controller.abort();
    };
  }, [load]);

  const dateRange = useMemo(() => {
    if (!data?.days.length) return weekStart;
    return `${formatWeekDate(data.days[0].localDate)} – ${formatWeekDate(data.days[6].localDate)}`;
  }, [data, weekStart]);

  async function runAction(
    action: () => Promise<unknown>,
    successMessage?: string
  ): Promise<boolean> {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await load();
      if (successMessage) setNotice(successMessage);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    const confirmEmpty =
      data.totals.totalSeconds === 0 &&
      window.confirm("This week has no recorded time. Submit an empty timesheet?");
    if (data.totals.totalSeconds === 0 && !confirmEmpty) return;
    void runAction(
      () =>
        apiFetch(
          `/api/w/${encodeURIComponent(slug)}/timesheets/${encodeURIComponent(weekStart)}/submit`,
          {
            method: "POST",
            body: JSON.stringify({
              timesheetId: data.timesheet.id,
              expectedVersion: data.timesheet.version,
              confirmEmpty,
            }),
          }
        ),
      "Timesheet submitted."
    );
  }

  function withdraw() {
    if (!data) return;
    void runAction(
      () =>
        apiFetch(
          `/api/w/${encodeURIComponent(slug)}/timesheets/${encodeURIComponent(weekStart)}/withdraw`,
          {
            method: "POST",
            body: JSON.stringify({
              timesheetId: data.timesheet.id,
              expectedVersion: data.timesheet.version,
            }),
          }
        ),
      "Submission withdrawn."
    );
  }

  function updateEntry(entry: TimeEntry) {
    void runAction(
      () =>
        apiFetch(`/api/w/${encodeURIComponent(slug)}/time-entries/${entry.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            expectedVersion: entry.version,
            changes: {
              description: editDescription,
              billable: editBillable,
            },
          }),
        }),
      "Entry updated."
    ).then((succeeded) => {
        if (succeeded) setEditingEntry(null);
    });
  }

  function deleteEntry(entry: TimeEntry) {
    if (!window.confirm("Delete this entry?")) return;
    void runAction(() =>
      apiFetch(`/api/w/${encodeURIComponent(slug)}/time-entries/${entry.id}`, {
        method: "DELETE",
        body: JSON.stringify({ expectedVersion: entry.version }),
      })
    );
  }

  function acknowledgeOverlap(entry: TimeEntry) {
    const note = window.prompt("Explain this overlap (at least 5 characters).");
    if (!note) return;
    void runAction(
      () =>
        apiFetch(
          `/api/w/${encodeURIComponent(slug)}/time-entries/${entry.id}/acknowledge-overlap`,
          {
            method: "POST",
            body: JSON.stringify({ expectedVersion: entry.version, note }),
          }
        ),
      "Overlap acknowledged."
    );
  }

  if (loading || (data && data.timesheet.weekStart !== weekStart)) {
    return (
      <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
        <div className="space-y-2">
          <div className="h-4 w-28 animate-pulse rounded bg-muted" />
          <div className="h-8 w-52 animate-pulse rounded bg-muted" />
        </div>
        <Card>
          <CardContent className="space-y-4 pt-4">
            <div className="h-5 w-40 animate-pulse rounded bg-muted" />
            <div className="h-24 animate-pulse rounded-lg bg-muted" />
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <Badge variant="outline" className="gap-1.5 font-normal">
            <CalendarDays aria-hidden="true" />
            {slug}
          </Badge>
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">My timesheet</h1>
            <p className="mt-1 text-sm text-muted-foreground">{dateRange}</p>
          </div>
        </div>
        <nav aria-label="Timesheet navigation" className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-label="Previous week"
            render={<Link href={`/w/${slug}/timesheet/${shiftWeek(weekStart, -7)}`} />}
          >
            <ArrowLeft aria-hidden="true" />
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label="Next week"
            render={<Link href={`/w/${slug}/timesheet/${shiftWeek(weekStart, 7)}`} />}
          >
            Next
            <ArrowRight aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            render={<Link href={`/w/${slug}/timer`} />}
          >
            <Timer aria-hidden="true" />
            Timer
          </Button>
        </nav>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
          <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <p>{notice}</p>
        </div>
      )}

      {data && (
        <>
          <section className="grid gap-4 sm:grid-cols-3" aria-label="Weekly totals">
            <Card>
              <CardContent className="flex items-center justify-between gap-4 pt-4">
                <div>
                  <p className="text-sm text-muted-foreground">Total time</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatDuration(data.totals.totalSeconds)}</p>
                </div>
                <span className="rounded-lg bg-primary/10 p-3 text-primary">
                  <Clock3 className="size-5" aria-hidden="true" />
                </span>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between gap-4 pt-4">
                <div>
                  <p className="text-sm text-muted-foreground">Billable time</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatDuration(data.totals.billableSeconds)}</p>
                </div>
                <span className="rounded-lg bg-muted p-3 text-muted-foreground">
                  <Check className="size-5" aria-hidden="true" />
                </span>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between gap-4 pt-4">
                <div>
                  <p className="text-sm text-muted-foreground">Timesheet status</p>
                  <Badge
                    className="mt-2 capitalize"
                    variant={
                      data.timesheet.status === "rejected"
                        ? "destructive"
                        : data.timesheet.status === "open"
                          ? "outline"
                          : "secondary"
                    }
                  >
                    {data.timesheet.status}
                  </Badge>
                </div>
                {data.timesheet.status === "submitted" || data.timesheet.status === "approved" ? (
                  <Check className="size-5 text-primary" aria-hidden="true" />
                ) : (
                  <CalendarDays className="size-5 text-muted-foreground" aria-hidden="true" />
                )}
              </CardContent>
            </Card>
          </section>

          {(data.timesheet.status === "open" ||
            data.timesheet.status === "rejected" ||
            data.timesheet.status === "submitted") && (
            <Card>
              <CardContent className="flex flex-col justify-between gap-4 pt-4 sm:flex-row sm:items-center">
                <div>
                  <p className="font-medium">
                    {data.timesheet.status === "submitted"
                      ? "This timesheet is awaiting approval."
                      : data.timesheet.status === "rejected"
                        ? "Review the requested changes before resubmitting."
                        : "Your week is ready to submit when your entries are complete."}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {formatDuration(data.totals.totalSeconds)} recorded across {data.days.length} days
                  </p>
                </div>
                <div className="flex gap-2">
                  {(data.timesheet.status === "open" || data.timesheet.status === "rejected") && (
                    <form onSubmit={submit}>
                      <Button type="submit" disabled={busy}>
                        <Send aria-hidden="true" />
                        {data.timesheet.status === "rejected" ? "Resubmit week" : "Submit week"}
                      </Button>
                    </form>
                  )}
                  {data.timesheet.status === "submitted" && (
                    <Button variant="outline" disabled={busy} onClick={withdraw}>
                      <Undo2 aria-hidden="true" />
                      Withdraw submission
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {data.timesheet.status === "rejected" && data.timesheet.decisionComment && (
            <Card className="border-destructive/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="size-4" aria-hidden="true" />
                  Changes requested
                </CardTitle>
                <CardDescription>Review the approver&apos;s feedback before resubmitting.</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm">{data.timesheet.decisionComment}</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Weekly summary</CardTitle>
              <CardDescription>Project totals by day. All values are calculated from entry seconds.</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-36">Project / task</TableHead>
                    {data.days.map((day) => (
                      <TableHead key={day.localDate} className="text-right">
                        <span>{day.label}</span>
                        <span className="mt-1 block font-normal text-muted-foreground">{day.localDate.slice(5)}</span>
                      </TableHead>
                    ))}
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.summary.map((row) => (
                    <TableRow key={`${row.projectId}:${row.taskId ?? ""}`}>
                      <TableCell className="font-medium">
                        {row.projectName}
                        {row.taskName && <span className="block font-normal text-muted-foreground">{row.taskName}</span>}
                      </TableCell>
                      {data.days.map((day) => (
                        <TableCell key={day.localDate} className="text-right tabular-nums">
                          {formatDuration(row.secondsByDate[day.localDate] ?? 0)}
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-medium tabular-nums">{formatDuration(row.rowTotalSeconds)}</TableCell>
                    </TableRow>
                  ))}
                  {data.summary.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                        No entries this week.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
                <TableFooter>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Daily total</TableHead>
                    {data.days.map((day) => (
                      <TableCell key={day.localDate} className="text-right tabular-nums">{formatDuration(day.totalSeconds)}</TableCell>
                    ))}
                    <TableCell className="text-right tabular-nums">{formatDuration(data.totals.totalSeconds)}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>

          <section className="space-y-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Entries by day</h2>
              <p className="mt-1 text-sm text-muted-foreground">Review the details and flags for each recorded entry.</p>
            </div>
            {data.days.map((day) => {
              const dayEntries = data.entries.filter((entry) => entry.localDate === day.localDate);
              return (
                <Card key={day.localDate}>
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <CardTitle>{day.label}, {formatWeekDate(day.localDate)}</CardTitle>
                      <CardDescription>{day.localDate} · {formatDuration(day.totalSeconds)}</CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {day.isWeekend && <Badge variant="secondary">Weekend</Badge>}
                      {day.holidayName && <Badge variant="secondary">Holiday: {day.holidayName}</Badge>}
                      {(day.isWeekend || day.holidayName) && day.isUnlocked && (
                        <Badge variant="outline" className="border-primary/30 text-primary">Unlocked</Badge>
                      )}
                    </div>
                  </CardHeader>
                  {dayEntries.length === 0 ? (
                    <CardContent className="pt-0">
                      <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">No entries for this day.</p>
                    </CardContent>
                  ) : (
                    <CardContent className="space-y-3 pt-0">
                      {dayEntries.map((entry) => (
                        <article key={entry.id} className="space-y-3 rounded-xl border p-4">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="font-medium">{entry.projectName}{entry.taskName ? ` / ${entry.taskName}` : ""}</p>
                              <p className="text-sm text-muted-foreground">{entry.description || "No description"}</p>
                              <p className="mt-2 text-xs text-muted-foreground">
                                {formatTime(entry.startAt, timeZone)}–{formatTime(entry.endAt, timeZone)} · {formatDuration(entry.durationSeconds)}
                                {entry.billable ? " · Billable" : ""}
                              </p>
                            </div>
                            {(data.timesheet.status === "open" || data.timesheet.status === "rejected") && (
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setEditingEntry(editingEntry === entry.id ? null : entry.id);
                                    setEditDescription(entry.description);
                                    setEditBillable(entry.billable);
                                  }}
                                >
                                  <Pencil aria-hidden="true" />
                                  Edit
                                </Button>
                                <Button variant="destructive" size="sm" onClick={() => deleteEntry(entry)}>
                                  <Trash2 aria-hidden="true" />
                                  Delete
                                </Button>
                              </div>
                            )}
                          </div>
                          {(entry.hasOverlap || entry.needsReview || entry.autoStopped) && (
                            <div className="flex flex-wrap items-center gap-2">
                              {entry.hasOverlap && <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300">Overlap{entry.overlapAckNote ? " acknowledged" : ""}</Badge>}
                              {entry.needsReview && <Badge variant="destructive">Needs review</Badge>}
                              {entry.autoStopped && <Badge variant="secondary">Auto-stopped</Badge>}
                              {entry.hasOverlap && !entry.overlapAckNote && (data.timesheet.status === "open" || data.timesheet.status === "rejected") && (
                                <Button variant="link" size="sm" onClick={() => acknowledgeOverlap(entry)}>Acknowledge overlap</Button>
                              )}
                            </div>
                          )}
                          {editingEntry === entry.id && (
                            <div className="grid gap-3 rounded-lg bg-muted/40 p-3 md:grid-cols-[1fr_auto_auto] md:items-end">
                              <div className="space-y-2">
                                <Label htmlFor={`description-${entry.id}`}>Description</Label>
                                <Input id={`description-${entry.id}`} value={editDescription} onChange={(event) => setEditDescription(event.target.value)} />
                              </div>
                              <Label className="min-h-8">
                                <input className="size-4 accent-primary" type="checkbox" checked={editBillable} onChange={(event) => setEditBillable(event.target.checked)} />
                                Billable
                              </Label>
                              <Button disabled={busy} onClick={() => updateEntry(entry)}>Save changes</Button>
                            </div>
                          )}
                        </article>
                      ))}
                    </CardContent>
                  )}
                </Card>
              );
            })}
          </section>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="size-4 text-muted-foreground" aria-hidden="true" />
                Approval history
              </CardTitle>
              <CardDescription>Submission and review activity for this week.</CardDescription>
            </CardHeader>
            {data.approvalHistory.length === 0 ? (
              <CardContent className="pt-0">
                <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">No approval activity yet.</p>
              </CardContent>
            ) : (
              <CardContent className="pt-0">
                <ol className="space-y-4">
                  {data.approvalHistory.map((event) => (
                    <li key={event.id} className="relative border-l border-border pb-1 pl-5 last:border-l-transparent">
                      <span className="absolute -left-1.5 top-1 size-3 rounded-full border-2 border-background bg-primary" aria-hidden="true" />
                      <p className="font-medium capitalize">{event.action.replace("_", " ")}</p>
                      <p className="text-sm text-muted-foreground">
                        {new Intl.DateTimeFormat(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone,
                        }).format(new Date(event.createdAt))}
                        {" · "}{event.fromStatus} → {event.toStatus}
                      </p>
                      {event.comment && <p className="mt-1 whitespace-pre-wrap text-sm">{event.comment}</p>}
                    </li>
                  ))}
                </ol>
              </CardContent>
            )}
          </Card>
        </>
      )}
    </main>
  );
}
