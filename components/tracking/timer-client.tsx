"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  Check,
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
  CardDescription,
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

interface ProjectsResponse {
  timeZone: string;
  weekStart: number;
  trackingProjects: TrackingProject[];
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

export function TimerClient({ slug }: { slug: string }) {
  const [options, setOptions] = useState<ProjectOptions | null>(null);
  const [timer, setTimer] = useState<ActiveTimer | null>(null);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [timeZone, setTimeZone] = useState("UTC");
  const [today, setToday] = useState("");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<TimeEntry | null>(
    null
  );
  const [serverOffset, setServerOffset] = useState(0);
  const [now, setNow] = useState(0);
  const [projectId, setProjectId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [description, setDescription] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const [manualDate, setManualDate] = useState("");
  const [manualStart, setManualStart] = useState("09:00");
  const [manualEnd, setManualEnd] = useState("10:00");
  const [manualProjectId, setManualProjectId] = useState("");
  const [manualTaskId, setManualTaskId] = useState("");
  const [manualDescription, setManualDescription] = useState("");
  const [editingEntry, setEditingEntry] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [manualError, setManualError] = useState("");
  const [notice, setNotice] = useState("");
  const zoneRef = useRef("UTC");
  const todayRef = useRef("");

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
    }
  }, [slug]);

  useEffect(() => {
    let mounted = true;
    const initialize = async () => {
      try {
        const response = await apiFetch<ProjectsResponse>(
          `/api/w/${encodeURIComponent(slug)}/projects`
        );
        if (!mounted) return;
        const projectOptions: ProjectOptions = {
          timeZone: response.timeZone,
          weekStart: response.weekStart,
          projects: response.trackingProjects,
        };
        zoneRef.current = projectOptions.timeZone;
        todayRef.current = todayInTimeZone(projectOptions.timeZone);
        setOptions(projectOptions);
        setTimeZone(projectOptions.timeZone);
        setToday(todayRef.current);
        setManualDate(todayRef.current);
        setProjectId(projectOptions.projects[0]?.id ?? "");
        setManualProjectId(projectOptions.projects[0]?.id ?? "");
        await refreshTimerAndEntries();
      } catch (cause) {
        if (mounted) setError(cause instanceof Error ? cause.message : "Could not load timer data.");
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void initialize();

    const refresh = () => {
      if (document.visibilityState === "visible") {
        void refreshTimerAndEntries().catch((cause: unknown) => {
          if (mounted) setError(cause instanceof Error ? cause.message : "Could not refresh timer.");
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
  }, [refreshTimerAndEntries, slug]);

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
    onFailure: (message: string) => void = setError
  ): Promise<boolean> {
    setBusy(true);
    onFailure("");
    setNotice("");
    try {
      await action();
      if (successMessage) setNotice(successMessage);
      try {
        await refreshTimerAndEntries();
      } catch (cause) {
        setError(
          `Saved successfully, but the timer could not refresh: ${
            cause instanceof Error ? cause.message : "Please refresh the page."
          }`
        );
      }
      return true;
    } catch (cause) {
      onFailure(cause instanceof Error ? cause.message : "The request failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function startOrSwitchTimer() {
    if (!projectId) {
      setError("Create or select an active project first.");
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
    );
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
    );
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
    );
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
      if (succeeded) setConfirmDiscardOpen(false);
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

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
        <div className="space-y-2">
          <div className="h-4 w-28 animate-pulse rounded bg-muted" />
          <div className="h-8 w-60 animate-pulse rounded bg-muted" />
        </div>
        <Card>
          <CardContent className="space-y-4 pt-4">
            <div className="h-6 w-40 animate-pulse rounded bg-muted" />
            <div className="h-32 animate-pulse rounded-lg bg-muted" />
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <Badge variant="outline" className="gap-1.5 font-normal">
            <Timer aria-hidden="true" />
            {slug}
          </Badge>
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Timer</h1>
            <p className="mt-1 text-sm text-muted-foreground">Track work and review today&apos;s entries.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {today && (
            <Badge variant="secondary" className="gap-1.5 px-3 py-1.5 font-normal">
              <CalendarDays aria-hidden="true" />
              {formatLocalDate(today)}
            </Badge>
          )}
          <Button
            variant="outline"
            nativeButton={false}
            render={
              <Link
                href={`/w/${slug}/timesheet/${getWeekStartForDate(today || todayInTimeZone(timeZone), options?.weekStart ?? 1)}`}
              />
            }
          >
            <ArrowUpRight aria-hidden="true" />
            View this week
          </Button>
        </div>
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

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Today's summary">
        <Card>
          <CardContent className="flex items-center justify-between gap-4 pt-4">
            <div>
              <p className="text-sm text-muted-foreground">Tracked today</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatDuration(totalSeconds)}</p>
            </div>
            <span className="rounded-xl bg-primary/10 p-3 text-primary">
              <Clock3 className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between gap-4 pt-4">
            <div>
              <p className="text-sm text-muted-foreground">Timer status</p>
              <p className="mt-1 text-2xl font-semibold">{timer ? "Running" : "Stopped"}</p>
            </div>
            <span className={`rounded-xl p-3 ${timer ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
              <Timer className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between gap-4 pt-4">
            <div>
              <p className="text-sm text-muted-foreground">Entries today</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{entries.length}</p>
            </div>
            <span className="rounded-xl bg-muted p-3 text-muted-foreground">
              <ListChecks className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock3 className="size-5 text-primary" aria-hidden="true" />
            Timer controls
          </CardTitle>
          <CardDescription>
            Choose a project and task, then start tracking your work.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {timer && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/20 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-4 md:p-5">
              <div className="flex items-center gap-3">
                <span className="relative flex size-3">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-40" />
                  <span className="relative inline-flex size-3 rounded-full bg-primary" />
                </span>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Currently tracking</p>
                  <p className="font-medium">{projectName}</p>
                  {timer.description && <p className="mt-0.5 text-sm text-muted-foreground">{timer.description}</p>}
                </div>
              </div>
              <p aria-live="off" className="font-mono text-4xl font-semibold tabular-nums tracking-tight">
                {formatClock(elapsedSeconds)}
              </p>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="timer-project">Project</Label>
              <Select
                value={projectId || null}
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
              {selectedProject?.taskRequired && (
                <p className="text-xs text-muted-foreground">A task is required for this project.</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="timer-description">Description</Label>
            <Input
              id="timer-description"
              className="h-10"
              maxLength={2000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What are you working on?"
            />
          </div>

          <div className="flex flex-wrap gap-2 border-t pt-4">
            {!timer ? (
              <Button disabled={busy || !projectId} onClick={startOrSwitchTimer}>
                <Play aria-hidden="true" />
                Start timer
              </Button>
            ) : (
              <>
                <Button disabled={busy} onClick={stopRunningTimer}>
                  <Square aria-hidden="true" />
                  Stop and save
                </Button>
                <Button variant="outline" disabled={busy} onClick={updateRunningTimer}>
                  Update timer
                </Button>
                <Button variant="destructive" disabled={busy} onClick={discardRunningTimer}>
                  <Trash2 aria-hidden="true" />
                  Discard
                </Button>
              </>
            )}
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
              Manual entry
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Today&apos;s entries</CardTitle>
            <CardDescription>{today} · {formatDuration(totalSeconds)} total</CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void refreshTimerAndEntries().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Refresh failed."))}
          >
            <RefreshCw aria-hidden="true" />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-3 pt-0">
          {entries.length === 0 ? (
            <div className="rounded-xl border border-dashed px-4 py-10 text-center">
              <Clock3 className="mx-auto size-8 text-muted-foreground/60" aria-hidden="true" />
              <p className="mt-3 font-medium">No time entries yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Start a timer or add a manual entry to begin your day.</p>
            </div>
          ) : (
            entries.map((entry) => (
              <article key={entry.id} className="space-y-3 rounded-xl border p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium">{entry.projectName}{entry.taskName ? ` / ${entry.taskName}` : ""}</p>
                    <p className="break-words text-sm text-muted-foreground">{entry.description || "No description"}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {formatTime(entry.startAt, timeZone)}–{formatTime(entry.endAt, timeZone)} · {formatDuration(entry.durationSeconds)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      nativeButton={false}
                      render={
                        <Link href={`/w/${slug}/timesheet/${getWeekStartForDate(entry.localDate, options?.weekStart ?? 1)}`} />
                      }
                    >
                      View week
                    </Button>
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
                  </div>
                </div>
                {(entry.hasOverlap || entry.needsReview || entry.autoStopped) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {entry.hasOverlap && <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300">Overlap</Badge>}
                    {entry.needsReview && <Badge variant="destructive">Needs review</Badge>}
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
