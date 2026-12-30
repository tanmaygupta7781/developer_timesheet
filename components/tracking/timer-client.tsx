"use client";

import Link from "next/link";
import { toast } from "sonner";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Clock3,
  ListChecks,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Square,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateDDMMYYYY, getWeekStartForDate } from "@/lib/time";
import {
  ActiveTimer,
  apiFetch,
  formatClock,
  formatDuration,
  formatTime,
  localTimeToIso,
  TimeEntry,
  todayInTimeZone,
  TrackingProject,
} from "./api-client";

interface ProjectOptions {
  timeZone: string;
  weekStart: number;
  projects: TrackingProject[];
}

export interface TimerClientInitialData {
  options: ProjectOptions;
  timer: ActiveTimer | null;
  entries: TimeEntry[];
  totalSeconds: number;
  serverNow: string;
  today: string;
}

interface TimerResponse {
  timer: ActiveTimer | null;
  serverNow: string;
}

interface EntryListResponse {
  entries: TimeEntry[];
  totalSeconds: number;
}

function formatLocalDate(date: string) {
  return formatDateDDMMYYYY(date);
}

function formatTodayHeading(date: string) {
  if (!date) return "";
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  if (Number.isNaN(parsed.getTime())) return formatLocalDate(date);
  return parsed.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function TimerClient({
  slug,
  initialData,
}: {
  slug: string;
  initialData: TimerClientInitialData;
}) {
  const [options] = useState<ProjectOptions>(initialData.options);
  const [timer, setTimer] = useState<ActiveTimer | null>(initialData.timer);
  const [entries, setEntries] = useState<TimeEntry[]>(initialData.entries);
  const [totalSeconds, setTotalSeconds] = useState(initialData.totalSeconds);
  const [timeZone] = useState(initialData.options.timeZone);
  const [today, setToday] = useState(initialData.today);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<TimeEntry | null>(
    null
  );
  const [serverOffset, setServerOffset] = useState(
    () => Date.parse(initialData.serverNow) - Date.now()
  );
  const [now, setNow] = useState(0);
  const [projectId, setProjectId] = useState(
    initialData.timer?.projectId ?? initialData.options.projects[0]?.id ?? ""
  );
  const [taskId, setTaskId] = useState(initialData.timer?.taskId ?? "");
  const [description, setDescription] = useState(initialData.timer?.description ?? "");
  const [manualOpen, setManualOpen] = useState(false);
  const [manualDate, setManualDate] = useState(initialData.today);
  const [manualStart, setManualStart] = useState("09:00");
  const [manualEnd, setManualEnd] = useState("10:00");
  const [manualProjectId, setManualProjectId] = useState(
    initialData.options.projects[0]?.id ?? ""
  );
  const [manualTaskId, setManualTaskId] = useState("");
  const [manualDescription, setManualDescription] = useState("");
  const [editingEntry, setEditingEntry] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [timerEditing, setTimerEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [manualError, setManualError] = useState("");
  const zoneRef = useRef(initialData.options.timeZone);
  const todayRef = useRef(initialData.today);

  const selectedProject = options?.projects.find((project) => project.id === projectId);
  const selectedManualProject = options?.projects.find(
    (project) => project.id === manualProjectId
  );
  const selectedTasks = selectedProject?.tasks ?? [];
  const selectedManualTasks = selectedManualProject?.tasks ?? [];
  const elapsedSeconds = timer
    ? Math.max(0, Math.floor((now + serverOffset - Date.parse(timer.startedAt)) / 1000))
    : 0;

  const refreshTimerAndEntries = useCallback(async () => {
    const currentDate = todayInTimeZone(zoneRef.current);
    if (currentDate !== todayRef.current) {
      todayRef.current = currentDate;
      setToday(currentDate);
      setManualDate(currentDate);
    }

    const [timerData, entryData] = await Promise.all([
      apiFetch<TimerResponse>(`/api/me/timer?slug=${encodeURIComponent(slug)}`),
      apiFetch<EntryListResponse>(
        `/api/w/${encodeURIComponent(slug)}/time-entries?date=${currentDate}`
      ),
    ]);
    setServerOffset(Date.parse(timerData.serverNow) - Date.now());
    setTimer(timerData.timer);
    setEntries(entryData.entries);
    setTotalSeconds(entryData.totalSeconds);
    if (timerData.timer) {
      setProjectId(timerData.timer.projectId);
      setTaskId(timerData.timer.taskId ?? "");
      setDescription(timerData.timer.description);
    } else {
      setTimerEditing(false);
    }
  }, [slug]);

  useEffect(() => {
    let mounted = true;

    const refresh = () => {
      if (document.visibilityState === "visible") {
        void refreshTimerAndEntries().catch((cause: unknown) => {
          if (mounted) {
            const message = cause instanceof Error ? cause.message : "Could not refresh timer.";
            setError(message);
            toast.error(message);
          }
        });
      }
    };
    window.addEventListener("focus", refresh);
    const interval = window.setInterval(refresh, 60000);
    return () => {
      mounted = false;
      window.removeEventListener("focus", refresh);
      window.clearInterval(interval);
    };
  }, [initialData.serverNow, refreshTimerAndEntries]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const projectName = useMemo(
    () =>
      options?.projects.find((project) => project.id === timer?.projectId)?.name ??
      "Current project",
    [options, timer]
  );

  async function runAction(
    action: () => Promise<unknown>,
    successMessage?: string,
    onFailure: (message: string) => void = () => undefined
  ): Promise<boolean> {
    setBusy(true);
    onFailure("");
    try {
      await action();
      if (successMessage) toast.success(successMessage);
      try {
        await refreshTimerAndEntries();
      } catch (cause) {
        const message = cause instanceof Error
          ? cause.message
          : "Please refresh the page.";
        toast.error(`Saved successfully, but the timer could not refresh: ${message}`);
      }
      return true;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The request failed.";
      onFailure(message);
      toast.error(message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function startOrSwitchTimer() {
    if (!projectId) {
      toast.error("Create or select an active project first.");
      return;
    }
    void runAction(
      () =>
        apiFetch(`/api/w/${encodeURIComponent(slug)}/timer`, {
          method: "POST",
          body: JSON.stringify({
            projectId,
            taskId: taskId || null,
            description,
            onRunning: "switch",
          }),
        }),
      timer ? "Timer switched." : "Timer started."
    ).then((succeeded) => {
      if (succeeded) window.dispatchEvent(new Event("workspace-timer-changed"));
    });
  }

  function stopRunningTimer() {
    if (!timer) return;
    void runAction(
      () =>
        apiFetch(`/api/me/timer/stop?slug=${encodeURIComponent(slug)}`, {
          method: "POST",
          body: JSON.stringify({ expectedVersion: timer.version }),
        }),
      "Timer stopped and entry saved."
    ).then((succeeded) => {
        if (succeeded) window.dispatchEvent(new Event("workspace-timer-changed"));
    });
  }

  function updateRunningTimer() {
    if (!timer) return;
    void runAction(
      () =>
        apiFetch(`/api/me/timer?slug=${encodeURIComponent(slug)}`, {
          method: "PATCH",
          body: JSON.stringify({
            expectedVersion: timer.version,
            projectId,
            taskId: taskId || null,
            description,
          }),
        }),
      "Running timer updated."
    ).then((succeeded) => {
      if (succeeded) {
        setTimerEditing(false);
        window.dispatchEvent(new Event("workspace-timer-changed"));
      }
    });
  }

  function discardRunningTimer() {
    if (!timer) return;
    setConfirmDiscardOpen(true);
  }

  function confirmDiscardTimer() {
    if (!timer) return;
    void runAction(
      () =>
        apiFetch(`/api/me/timer?slug=${encodeURIComponent(slug)}`, {
          method: "DELETE",
          body: JSON.stringify({ expectedVersion: timer.version }),
        }),
      "Timer discarded."
    ).then((succeeded) => {
      if (succeeded) {
        setConfirmDiscardOpen(false);
        window.dispatchEvent(new Event("workspace-timer-changed"));
      }
    });
  }

  function createEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setManualError("");
    if (!options || !manualProjectId) {
      setManualError("Select a project for this entry.");
      return;
    }
    let startAt: string;
    let endAt: string;
    try {
      startAt = localTimeToIso(manualDate, manualStart, timeZone);
      endAt = localTimeToIso(manualDate, manualEnd, timeZone);
    } catch (cause) {
      setManualError(cause instanceof Error ? cause.message : "Enter a valid local time.");
      return;
    }
    void runAction(
      () =>
        apiFetch(`/api/w/${encodeURIComponent(slug)}/time-entries`, {
          method: "POST",
          body: JSON.stringify({
            projectId: manualProjectId,
            taskId: manualTaskId || null,
            description: manualDescription,
            startAt,
            endAt,
            timeZone,
          }),
        }),
        "Manual time entry added.",
        setManualError
    ).then((succeeded) => {
          if (succeeded) {
            setManualOpen(false);
            setManualError("");
          }
    });
  }

  function saveEntryEdit(entry: TimeEntry) {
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
    const note = window.prompt("Add a note explaining this overlap (at least 5 characters).");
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
    <main className="mx-auto flex h-dvh min-h-0 w-full flex-col space-y-6 overflow-hidden px-4 py-6 md:px-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Today <span aria-hidden="true">—</span> {formatTodayHeading(today)}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Start a live timer or add manual entries. Only 1 timer runs per employee.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setManualDate(today);
              setManualProjectId(projectId || options?.projects[0]?.id || "");
              setManualError("");
              setError("");
              setManualOpen(true);
            }}
          >
            <Plus aria-hidden="true" />
            Manual Entry
          </Button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Today's summary">
        <Card className="shadow-sm">
          <CardContent className="flex items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm text-muted-foreground">Tracked today</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatDuration(totalSeconds)}</p>
            </div>
            <span className="rounded-lg border p-2.5 text-muted-foreground">
              <Clock3 className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardContent className="flex items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm text-muted-foreground">Timer status</p>
              <p className="mt-1 text-2xl font-semibold">{timer ? "Running" : "Stopped"}</p>
            </div>
            <span className="rounded-lg border p-2.5 text-muted-foreground">
              <Timer className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardContent className="flex items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm text-muted-foreground">Entries today</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{entries.length}</p>
            </div>
            <span className="rounded-lg border p-2.5 text-muted-foreground">
              <ListChecks className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
      </section>

      <section
        className="rounded-xl border border-border bg-card p-5 shadow-sm"
        aria-label="Timer controls"
      >
        <div className="grid items-end gap-3 lg:grid-cols-[1fr_1fr_2fr_auto]">
          <div className="space-y-2">
            <Label htmlFor="timer-project">Project</Label>
            <Select
              value={projectId || null}
              disabled={Boolean(timer && !timerEditing)}
              onValueChange={(value) => {
                const nextId = value ?? "";
                setProjectId(nextId);
                setTaskId("");
              }}
            >
              <SelectTrigger id="timer-project" className="h-10 w-full">
                <SelectValue placeholder="Select a project">
                  {(value) =>
                    options?.projects.find((project) => project.id === value)?.name ??
                    "Select a project"
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {options?.projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                      <span className="truncate">{project.name}</span>
                      {project.code && <span className="font-mono text-xs text-muted-foreground">{project.code}</span>}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="timer-task">Task</Label>
            <Select
              value={taskId || "__no_task__"}
              disabled={Boolean(timer && !timerEditing)}
              onValueChange={(value) => setTaskId(value === "__no_task__" ? "" : value ?? "")}
            >
              <SelectTrigger id="timer-task" className="h-10 w-full">
                <SelectValue placeholder="Choose a task">
                  {(value) =>
                    value === "__no_task__"
                      ? "No task"
                      : selectedTasks.find((task) => task.id === value)?.name ?? "Choose a task"
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__no_task__">No task</SelectItem>
                {selectedTasks.map((task) => (
                  <SelectItem key={task.id} value={task.id}>{task.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="timer-description">Description</Label>
            <Input
              id="timer-description"
              className="h-10"
              maxLength={2000}
              value={description}
              disabled={Boolean(timer && !timerEditing)}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What are you working on?"
            />
          </div>
          <div className="flex items-end gap-2">
            {timer ? (
              <>
                <span
                  aria-live="off"
                  className="flex h-10 min-w-28 items-center justify-center rounded-md bg-slate-100 px-3 font-mono text-lg font-semibold tabular-nums dark:bg-slate-900"
                >
                  {formatClock(elapsedSeconds)}
                </span>
                <Button
                  className="h-10 bg-red-600 text-white hover:bg-red-700"
                  disabled={busy}
                  onClick={stopRunningTimer}
                >
                  <Square aria-hidden="true" />
                  Stop
                </Button>
              </>
            ) : (
              <Button
                className="h-10"
                disabled={busy || !projectId}
                onClick={startOrSwitchTimer}
              >
                <Play aria-hidden="true" />
                Start timer
              </Button>
            )}
          </div>
        </div>

        {timer && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-sm text-muted-foreground">
            <div className="space-y-2">
              <p>
                Started {formatTime(timer.startedAt, timeZone)} · Running on {projectName}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {timerEditing ? (
                <Button size="sm" disabled={busy} onClick={updateRunningTimer}>
                  Save
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => setTimerEditing(true)}
                >
                  Update
                </Button>
              )}
              <Button variant="ghost" size="sm" className="text-destructive" disabled={busy} onClick={discardRunningTimer}>
                Discard
              </Button>
            </div>
          </div>
        )}
      </section>

      <Card className="!pt-0 max-h-[28rem] min-h-0 gap-0 overflow-hidden">
        <CardHeader className="shrink-0 border-b py-4">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-base">Today&apos;s Entries</CardTitle>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tabular-nums">{formatDuration(totalSeconds)}</span>
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={
                  <Link
                    href={`/w/${slug}/timesheet/${getWeekStartForDate(today || todayInTimeZone(timeZone), options?.weekStart ?? 1)}`}
                  />
                }
              >
                View this week
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void refreshTimerAndEntries().catch((cause: unknown) => {
                  const message = cause instanceof Error ? cause.message : "Refresh failed.";
                  setError(message);
                  toast.error(message);
                })}
              >
                <RefreshCw aria-hidden="true" />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="max-h-[24rem] space-y-2 overflow-y-auto p-3">
          {entries.length === 0 ? (
            <div className="rounded-xl border border-dashed px-4 py-10 text-center">
              <Clock3 className="mx-auto size-8 text-muted-foreground/60" aria-hidden="true" />
              <p className="mt-3 font-medium">No time entries yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Start a timer or add a manual entry to begin your day.</p>
            </div>
          ) : (
            entries.map((entry) => (
              <article key={entry.id} className="space-y-2 rounded-lg border px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold leading-6">
                      {entry.projectName}
                      {entry.taskName ? (
                        <>
                          {" / "}
                          {entry.taskName}
                        </>
                      ) : null}
                      {entry.needsReview && (
                        <Badge variant="destructive" className="ml-2 h-5 align-middle leading-none">
                          Needs review
                        </Badge>
                      )}
                    </p>
                    <p className="mt-0.5 break-words text-sm text-muted-foreground">
                      {entry.description || "No description"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <span className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatTime(entry.startAt, timeZone)} – {formatTime(entry.endAt, timeZone)}
                    </span>
                    <span className="min-w-14 text-right text-sm font-semibold tabular-nums">
                      {formatDuration(entry.durationSeconds)}
                    </span>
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
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive"
                      onClick={() => deleteEntry(entry)}
                    >
                      <Trash2 aria-hidden="true" />
                      Delete
                    </Button>
                  </div>
                </div>
                {(entry.hasOverlap || entry.needsReview || entry.autoStopped) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {entry.hasOverlap && <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300">Overlap</Badge>}
                    {entry.autoStopped && <Badge variant="secondary">Auto-stopped</Badge>}
                    {entry.hasOverlap && !entry.overlapAckNote && (
                      <Button variant="link" size="sm" onClick={() => acknowledgeOverlap(entry)}>Acknowledge overlap</Button>
                    )}
                  </div>
                )}
                {editingEntry === entry.id && (
                  <div className="grid gap-3 rounded-lg bg-muted/40 p-3 md:grid-cols-[1fr_auto] md:items-end">
                    <div className="space-y-2">
                      <Label htmlFor={`entry-description-${entry.id}`}>Description</Label>
                      <Input
                        id={`entry-description-${entry.id}`}
                        value={editDescription}
                        onChange={(event) => setEditDescription(event.target.value)}
                      />
                    </div>
                    <Button disabled={busy} onClick={() => saveEntryEdit(entry)}>Save changes</Button>
                  </div>
                )}
              </article>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog
        open={manualOpen}
        onOpenChange={(open) => {
          setManualOpen(open);
          if (!open) setManualError("");
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Add manual entry</DialogTitle>
            <DialogDescription>
              Enter the local date and times for this work. Times are saved using your profile time zone.
            </DialogDescription>
          </DialogHeader>
          {manualError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{manualError}</p>
            </div>
          )}
          <form className="space-y-4" onSubmit={createEntry}>
            <div className="space-y-2">
              <Label htmlFor="manual-date">Date</Label>
              <Input id="manual-date" className="h-10" type="date" required value={manualDate} onChange={(event) => setManualDate(event.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="manual-start">Start time</Label>
                <Input id="manual-start" className="h-10" type="time" required value={manualStart} onChange={(event) => setManualStart(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="manual-end">End time</Label>
                <Input id="manual-end" className="h-10" type="time" required value={manualEnd} onChange={(event) => setManualEnd(event.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-project">Project</Label>
              <Select
                value={manualProjectId || null}
                onValueChange={(value) => {
                  const nextId = value ?? "";
                  setManualProjectId(nextId);
                  setManualTaskId("");
                }}
              >
                <SelectTrigger id="manual-project" className="h-10 w-full">
                  <SelectValue placeholder="Select a project">
                    {(value) =>
                      options?.projects.find((project) => project.id === value)?.name ??
                      "Select a project"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {options?.projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                        <span className="truncate">{project.name}</span>
                        {project.code && <span className="font-mono text-xs text-muted-foreground">{project.code}</span>}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-task">Task</Label>
              <Select
                value={manualTaskId || "__no_task__"}
                onValueChange={(value) => setManualTaskId(value === "__no_task__" ? "" : value ?? "")}
              >
                <SelectTrigger id="manual-task" className="h-10 w-full">
                  <SelectValue placeholder="Choose a task">
                    {(value) =>
                      value === "__no_task__"
                        ? "No task"
                        : selectedManualTasks.find((task) => task.id === value)?.name ?? "Choose a task"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__no_task__">No task</SelectItem>
                  {selectedManualTasks.map((task) => (
                    <SelectItem key={task.id} value={task.id}>{task.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedManualProject?.taskRequired && (
                <p className="text-xs text-muted-foreground">A task is required for this project.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-description">Description</Label>
              <Input id="manual-description" className="h-10" maxLength={2000} value={manualDescription} onChange={(event) => setManualDescription(event.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setManualOpen(false)}>
                <X aria-hidden="true" />
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !manualProjectId}>
                <Plus aria-hidden="true" />
                Save entry
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDiscardOpen}
        onOpenChange={setConfirmDiscardOpen}
        title="Discard running timer?"
        description="Discard this running timer without saving a time entry?"
        confirmLabel="Discard"
        confirmVariant="destructive"
        isPending={busy}
        onConfirm={confirmDiscardTimer}
      />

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
