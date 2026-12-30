"use client";

import Link from "next/link";
import { toast } from "sonner";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  History,
  Pencil,
  Timer,
  Trash2,
  Undo2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Card,
  CardContent,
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
import { formatDateDDMMYYYY } from "@/lib/time";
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
  actorName: string;
  comment: string | null;
  totalSeconds: number;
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
  };
  approvalHistory: ApprovalEvent[];
}

function shiftWeek(weekStart: string, days: number) {
  const date = new Date(`${weekStart}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatWeekDate(date: string) {
  return formatDateDDMMYYYY(date);
}

function isLockedDay(day: WeeklyData["days"][number]) {
  return (day.isWeekend || day.holidayName !== null) && !day.isUnlocked;
}

function formatWeekHeading(start: string, end: string) {
  const startDate = new Date(`${start}T00:00:00.000Z`);
  const endDate = new Date(`${end}T00:00:00.000Z`);
  const monthDay = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const year = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    timeZone: "UTC",
  }).format(endDate);
  return `${monthDay.format(startDate)} – ${monthDay.format(endDate)}, ${year}`;
}

function formatApprovalAction(action: string) {
  switch (action) {
    case "submit":
      return "Submitted";
    case "withdraw":
      return "Withdrawn";
    case "approve":
      return "Approved";
    case "reject":
      return "Rejected";
    case "reopen":
      return "Reopened";
    case "auto_approve":
      return "Auto-approved";
    default:
      return action.replaceAll("_", " ");
  }
}

export function TimesheetClient({
  slug,
  weekStart,
  initialData,
  timeZone: initialTimeZone,
}: {
  slug: string;
  weekStart: string;
  initialData: WeeklyData;
  timeZone: string;
}) {
  const [data, setData] = useState<WeeklyData>(initialData);
  const [timeZone] = useState(initialTimeZone);
  const [editingEntry, setEditingEntry] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<TimeEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const result = await apiFetch<WeeklyData>(
      `/api/w/${encodeURIComponent(slug)}/timesheets/${encodeURIComponent(weekStart)}`,
      { signal }
    );
    setData(result);
    setError("");
  }, [slug, weekStart]);

  const dateRange = useMemo(() => {
    if (!data?.days.length) return weekStart;
    return formatWeekHeading(data.days[0].localDate, data.days[6].localDate);
  }, [data, weekStart]);
  const selectedDay = data?.days.find((day) => day.localDate === selectedDate)
    ?? data?.days.find((day) => day.totalSeconds > 0)
    ?? data?.days[0];
  const selectedDayEntries = selectedDay
    ? data?.entries.filter((entry) => entry.localDate === selectedDay.localDate) ?? []
    : [];

  async function runAction(
    action: () => Promise<unknown>,
    successMessage?: string
  ): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
      if (successMessage) toast.success(successMessage);
      return true;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The request failed.";
      setError(message);
      toast.error(message);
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
            },
          }),
        }),
      "Entry updated."
    ).then((succeeded) => {
        if (succeeded) setEditingEntry(null);
    });
  }

  function deleteEntry(entry: TimeEntry) {
    setConfirmDeleteEntry(entry);
  }

  function confirmDeleteSelectedEntry() {
    if (!confirmDeleteEntry) return;
    const target = confirmDeleteEntry;
    void runAction(
      () =>
        apiFetch(`/api/w/${encodeURIComponent(slug)}/time-entries/${target.id}`, {
          method: "DELETE",
          body: JSON.stringify({ expectedVersion: target.version }),
        }),
      "Entry deleted."
    ).then((succeeded) => {
      if (succeeded) setConfirmDeleteEntry(null);
    });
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

  return (
    <main className="w-full min-w-0 space-y-4 p-4 md:px-8 md:py-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">My Week</h1>
          <nav aria-label="Timesheet navigation" className="flex items-center rounded-lg border bg-card">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous week"
              nativeButton={false}
              render={<Link href={`/w/${slug}/timesheet/${shiftWeek(weekStart, -7)}`} />}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <span className="border-x px-3 py-2 text-sm font-medium">{dateRange}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next week"
              nativeButton={false}
              render={<Link href={`/w/${slug}/timesheet/${shiftWeek(weekStart, 7)}`} />}
            >
              <ArrowRight aria-hidden="true" />
            </Button>
          </nav>
          {data && (
            <Badge
              variant={data.timesheet.status === "rejected" ? "destructive" : "secondary"}
              className="capitalize"
            >
              {data.timesheet.status}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href={`/w/${slug}/timer`} />}
          >
            <Timer aria-hidden="true" />
            Timer
          </Button>
          {data?.timesheet.status === "open" || data?.timesheet.status === "rejected" ? (
            <form onSubmit={submit}>
              <Button type="submit" disabled={busy}>
                {data.timesheet.status === "rejected" ? "Resubmit Week" : "Submit Week"}
              </Button>
            </form>
          ) : data?.timesheet.status === "submitted" ? (
            <Button variant="outline" disabled={busy} onClick={withdraw}>
              <Undo2 aria-hidden="true" />
              Withdraw
            </Button>
          ) : null}
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}
      {data?.timesheet.status === "rejected" && data.timesheet.decisionComment && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            <span className="font-semibold">Week rejected:</span>{" "}
            {data.timesheet.decisionComment}
          </p>
        </div>
      )}

      {data && (
        <>
          <Card className="!pt-0 !pb-0 max-h-[20rem] gap-0 overflow-hidden">
            <CardHeader className="flex shrink-0 flex-row flex-wrap items-center justify-between gap-2 border-b py-2">
              <CardTitle className="text-base">Weekly Summary (Read-Only Totals)</CardTitle>
              <p className="text-xs text-muted-foreground">
                Sat/Sun &amp; Holidays locked by default unless unlocked by Admin
              </p>
            </CardHeader>
            <CardContent className="max-h-[16.25rem] overflow-auto p-0 [&>div]:!overflow-visible">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="sticky top-0 z-30 min-w-44 bg-muted pl-4 align-middle">Project / Task</TableHead>
                    {data.days.map((day) => (
                      <TableHead key={day.localDate} className="sticky top-0 z-30 min-w-24 bg-muted p-1 text-center align-middle">
                        <button
                          type="button"
                          className="relative flex h-14 w-full cursor-pointer items-center justify-center rounded-md px-1 transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                          aria-pressed={(selectedDay?.localDate ?? "") === day.localDate}
                          onClick={() => setSelectedDate(day.localDate)}
                        >
                          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap leading-4">
                            {day.label} {Number(day.localDate.slice(-2))}
                          </span>
                          <span className="absolute inset-x-0 bottom-0 flex h-5 items-center justify-center gap-1">
                            {day.holidayName && (
                              <Badge variant="outline" className="h-5 border-amber-500/30 px-2 text-[0.625rem] text-amber-700">
                                {day.holidayName}
                              </Badge>
                            )}
                            {day.isWeekend && (
                              <Badge variant="outline" className="h-5 px-2 text-[0.625rem]">
                                Weekend
                              </Badge>
                            )}
                          </span>
                        </button>
                      </TableHead>
                    ))}
                    <TableHead className="sticky top-0 z-30 min-w-20 bg-muted pr-4 text-right align-middle">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.summary.map((row) => (
                    <TableRow key={`${row.projectId}:${row.taskId ?? ""}`}>
                      <TableCell className="py-1.5 pl-4 font-mono text-xs font-semibold">
                        {row.projectName}
                        {row.taskName && <span className="block font-normal text-muted-foreground">{row.taskName}</span>}
                      </TableCell>
                      {data.days.map((day) => (
                        <TableCell
                          key={day.localDate}
                          className={`py-1.5 text-center font-mono text-xs tabular-nums ${day.isWeekend || day.holidayName ? "text-muted-foreground" : ""}`}
                        >
                          {isLockedDay(day) ? "--" : formatDuration(row.secondsByDate[day.localDate] ?? 0)}
                        </TableCell>
                      ))}
                      <TableCell className="py-1.5 pr-4 text-right font-mono text-xs font-semibold tabular-nums">{formatDuration(row.rowTotalSeconds)}</TableCell>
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
                  <TableRow className="bg-muted/40 font-semibold hover:bg-muted/40">
                    <TableHead className="sticky bottom-0 z-20 bg-muted pl-4 font-mono">Daily Total</TableHead>
                    {data.days.map((day) => (
                      <TableCell key={day.localDate} className="sticky bottom-0 z-20 bg-muted py-1.5 text-center font-mono text-xs tabular-nums">{isLockedDay(day) ? "--" : formatDuration(day.totalSeconds)}</TableCell>
                    ))}
                    <TableCell className="sticky bottom-0 z-20 bg-muted py-1.5 pr-4 text-right font-mono text-xs font-bold tabular-nums text-primary">{formatDuration(data.totals.totalSeconds)}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>

          {selectedDay && (
            <Card className="!pt-0 !pb-0 max-h-[13.75rem] gap-0 overflow-hidden">
              <CardHeader className="flex shrink-0 flex-row items-center justify-between gap-3 border-b py-2">
                <CardTitle className="text-base">
                  Timed Entries · {selectedDay.label}, {formatWeekDate(selectedDay.localDate)}
                </CardTitle>
                <span className="font-mono text-sm font-semibold tabular-nums">
                  {formatDuration(selectedDay.totalSeconds)}
                </span>
              </CardHeader>
              {selectedDayEntries.length === 0 ? (
                <CardContent className="max-h-[11.25rem] overflow-y-auto p-4">
                  <p className="text-sm text-muted-foreground">No entries for this day.</p>
                </CardContent>
              ) : (
                <CardContent className="max-h-[12.125rem] divide-y overflow-y-auto p-0">
                  {selectedDayEntries.map((entry) => (
                    <article key={entry.id} className="space-y-1 px-4 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <p className="font-semibold">
                              {entry.projectName}
                              {entry.taskName && <span className="font-normal text-muted-foreground"> / {entry.taskName}</span>}
                            </p>
                            {entry.needsReview && (
                              <Badge variant="destructive" className="h-5 px-2 text-[0.625rem]">
                                Needs review
                              </Badge>
                            )}
                          </div>
                          {entry.description && (
                            <p className="text-sm text-muted-foreground">{entry.description}</p>
                          )}
                          {(entry.hasOverlap || entry.autoStopped) && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {entry.hasOverlap && <Badge variant="outline" className="h-5 border-amber-500/30 px-2 text-[0.625rem] text-amber-700">Overlap{entry.overlapAckNote ? " acknowledged" : ""}</Badge>}
                              {entry.autoStopped && <Badge variant="secondary" className="h-5 px-2 text-[0.625rem]">Auto-stopped</Badge>}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <span className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                            {formatTime(entry.startAt, timeZone)} – {formatTime(entry.endAt, timeZone)}
                          </span>
                          <span className="min-w-12 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatDuration(entry.durationSeconds)}
                          </span>
                          {(data.timesheet.status === "open" || data.timesheet.status === "rejected") && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEditingEntry(editingEntry === entry.id ? null : entry.id);
                                  setEditDescription(entry.description);
                                }}
                              >
                                <Pencil aria-hidden="true" />
                                Edit
                              </Button>
                              <Button variant="destructive" size="sm" onClick={() => deleteEntry(entry)}>
                                <Trash2 aria-hidden="true" />
                                Delete
                              </Button>
                              {entry.hasOverlap && !entry.overlapAckNote && (
                                <Button variant="link" size="sm" onClick={() => acknowledgeOverlap(entry)}>
                                  Acknowledge overlap
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                      {editingEntry === entry.id && (
                        <div className="grid gap-3 rounded-lg bg-muted/40 p-3 md:grid-cols-[1fr_auto] md:items-end">
                          <div className="space-y-2">
                            <Label htmlFor={`description-${entry.id}`}>Description</Label>
                            <Input id={`description-${entry.id}`} value={editDescription} onChange={(event) => setEditDescription(event.target.value)} />
                          </div>
                          <Button disabled={busy} onClick={() => updateEntry(entry)}>Save changes</Button>
                        </div>
                      )}
                    </article>
                  ))}
                </CardContent>
              )}
            </Card>
          )}

          <Card className="!pt-0 !pb-0 max-h-[10.75rem] gap-0 overflow-hidden">
            <CardHeader className="shrink-0 border-b py-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="size-4 text-muted-foreground" aria-hidden="true" />
                Approval History (approval events)
              </CardTitle>
            </CardHeader>
            {data.approvalHistory.length === 0 ? (
              <CardContent className="max-h-[10.25rem] overflow-y-auto p-4">
                <p className="text-sm text-muted-foreground">No approval activity yet.</p>
              </CardContent>
            ) : (
              <CardContent className="max-h-[7.25rem] divide-y overflow-y-auto p-0">
                {data.approvalHistory.map((event) => (
                    <div key={event.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-2 text-sm">
                      <p>
                        <span className="font-semibold">
                          {formatApprovalAction(event.action)} by {event.actorName}
                        </span>
                        {event.comment && <span className="text-muted-foreground"> — “{event.comment}”</span>}
                      </p>
                      <span className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatWeekDate(event.createdAt)} {formatTime(event.createdAt, timeZone)}
                      </span>
                    </div>
                  ))}
              </CardContent>
            )}
          </Card>
        </>
      )}
      <ConfirmDialog
        open={confirmDeleteEntry !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteEntry(null);
        }}
        title="Delete time entry?"
        description="Delete this entry? It can no longer be included in the week."
        confirmLabel="Delete"
        confirmVariant="destructive"
        isPending={busy}
        onConfirm={confirmDeleteSelectedEntry}
      />
    </main>
  );
}
