"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  formatDateTime,
  formatDayHeader,
  formatDurationHM,
  formatLongDate,
  formatTimeOnly,
  formatWeekRange,
  getProjectDotClass,
  type ApprovalEventAction,
  type ApprovalTimesheetStatus,
  type TimesheetReviewDetail,
} from "@/components/approvals/types";
import {
  approveTimesheetAction,
  fetchReviewDetailAction,
  rejectTimesheetAction,
} from "@/app/w/[slug]/approvals/actions";

interface ReviewDialogProps {
  slug: string;
  timesheetId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onActionComplete: (message: string) => void;
  onRequestReopen: (detail: TimesheetReviewDetail) => void;
}

function StatusPill({ status }: { status: ApprovalTimesheetStatus }) {
  const styles: Record<ApprovalTimesheetStatus, string> = {
    open: "border-slate-200 bg-slate-50 text-slate-700",
    submitted: "border-blue-200 bg-blue-50 text-blue-700",
    approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
    rejected: "border-rose-200 bg-rose-50 text-rose-700",
  };
  const labels: Record<ApprovalTimesheetStatus, string> = {
    open: "Open",
    submitted: "Submitted",
    approved: "Approved",
    rejected: "Rejected",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        styles[status]
      )}
    >
      {labels[status]}
    </span>
  );
}

function getEventMeta(action: ApprovalEventAction): {
  label: string;
  dotClass: string;
} {
  switch (action) {
    case "submit":
      return { label: "Submitted", dotClass: "bg-blue-600" };
    case "withdraw":
      return { label: "Withdrawn", dotClass: "bg-slate-500" };
    case "approve":
      return { label: "Approved", dotClass: "bg-emerald-600" };
    case "auto_approve":
      return { label: "Auto-approved", dotClass: "bg-emerald-600" };
    case "reject":
      return { label: "Rejected", dotClass: "bg-rose-600" };
    case "reopen":
      return { label: "Reopened", dotClass: "bg-amber-500" };
  }
}

export function ReviewDialog({
  slug,
  timesheetId,
  open,
  onOpenChange,
  onActionComplete,
  onRequestReopen,
}: ReviewDialogProps) {
  const [fetchState, setFetchState] = React.useState<{
    timesheetId: string;
    detail: TimesheetReviewDetail | null;
    error: string | null;
  } | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [comment, setComment] = React.useState("");
  const [submittingAction, setSubmittingAction] = React.useState<
    "approve" | "reject" | null
  >(null);

  React.useEffect(() => {
    if (!open || !timesheetId) return;

    let cancelled = false;
    fetchReviewDetailAction(slug, timesheetId).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setFetchState({ timesheetId, detail: null, error: res.error });
        return;
      }
      setFetchState({ timesheetId, detail: res.data, error: null });
    });

    return () => {
      cancelled = true;
    };
  }, [open, slug, timesheetId]);

  const currentMatch =
    timesheetId && fetchState?.timesheetId === timesheetId ? fetchState : null;
  const loading = open && Boolean(timesheetId) && currentMatch === null;
  const detail = currentMatch?.detail ?? null;
  const loadError = currentMatch?.error ?? null;

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setComment("");
      setActionError(null);
      setFetchState(null);
    }
    onOpenChange(nextOpen);
  }

  async function handleApprove() {
    if (!detail) return;
    setActionError(null);
    setSubmittingAction("approve");
    const res = await approveTimesheetAction(
      slug,
      detail.timesheetId,
      detail.version
    );
    setSubmittingAction(null);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    handleOpenChange(false);
    onActionComplete(
      `Approved ${detail.memberName}'s timesheet (${formatWeekRange(detail.weekStart)}).`
    );
  }

  async function handleReject() {
    if (!detail) return;
    const trimmed = comment.trim();
    if (trimmed.length < 5) {
      setActionError(
        "Please provide a rejection reason (at least 5 characters) explaining what needs to be fixed."
      );
      return;
    }
    setActionError(null);
    setSubmittingAction("reject");
    const res = await rejectTimesheetAction(
      slug,
      detail.timesheetId,
      detail.version,
      trimmed
    );
    setSubmittingAction(null);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    handleOpenChange(false);
    onActionComplete(
      `Rejected ${detail.memberName}'s timesheet (${formatWeekRange(detail.weekStart)}).`
    );
  }

  const billablePercent =
    detail && detail.totalSeconds > 0
      ? Math.round((detail.billableSeconds / detail.totalSeconds) * 100)
      : 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        {/* Header */}
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
          <div className="flex flex-wrap items-center gap-2.5">
            <DialogTitle className="text-lg font-semibold">
              {detail ? detail.memberName : "Review Timesheet"}
            </DialogTitle>
            {detail && <StatusPill status={detail.status} />}
            {detail?.selfApproved && (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                Self-approved
              </span>
            )}
          </div>
          <DialogDescription>
            {detail
              ? `${formatWeekRange(detail.weekStart, true)} · ${detail.memberEmail}`
              : "Loading timesheet entries and approval history..."}
          </DialogDescription>
        </DialogHeader>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin text-blue-600" />
              <span>Loading timesheet details...</span>
            </div>
          )}

          {loadError && !loading && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{loadError}</span>
            </div>
          )}

          {detail && !loading && (
            <>
              {/* Top Stats Row */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    Total Hours
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                    {formatDurationHM(detail.totalSeconds)}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    Billable Hours
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
                      {formatDurationHM(detail.billableSeconds)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      ({billablePercent}%)
                    </span>
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    Submitted
                  </div>
                  <div className="mt-1 text-sm font-medium text-foreground">
                    {formatDateTime(detail.submittedAt)}
                  </div>
                </div>
              </div>

              {/* Rejection Banner */}
              {detail.status === "rejected" && detail.decisionComment && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  <XCircle className="mt-0.5 size-4 shrink-0 text-rose-600" />
                  <div className="space-y-0.5">
                    <div className="font-semibold">
                      Rejected{detail.decidedByName ? ` by ${detail.decidedByName}` : ""}
                    </div>
                    <p className="whitespace-pre-wrap text-rose-700">
                      {detail.decisionComment}
                    </p>
                  </div>
                </div>
              )}

              {/* Self-approval warning/notice */}
              {detail.status === "submitted" && detail.isSelfTimesheet && (
                <div
                  className={cn(
                    "flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm",
                    detail.canDecide
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  )}
                >
                  <ShieldAlert
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      detail.canDecide ? "text-amber-600" : "text-slate-500"
                    )}
                  />
                  <span>
                    {detail.canDecide
                      ? "You are the sole active admin in this workspace. Approving will record this timesheet as self-approved."
                      : detail.cannotDecideReason}
                  </span>
                </div>
              )}

              {/* Read-only Weekly Summary Grid */}
              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Weekly Summary
                </h3>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full min-w-[640px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                        <th className="px-3 py-2 text-left font-medium">
                          Project / Task
                        </th>
                        {detail.weekDates.map((iso) => {
                          const { weekday, dayLabel } = formatDayHeader(iso);
                          return (
                            <th
                              key={iso}
                              className="px-2 py-2 text-center font-medium whitespace-nowrap"
                            >
                              <div>{weekday}</div>
                              <div className="text-[11px] font-normal text-muted-foreground/80">
                                {dayLabel}
                              </div>
                            </th>
                          );
                        })}
                        <th className="px-3 py-2 text-right font-medium">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {detail.summaryRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={9}
                            className="px-3 py-6 text-center text-sm text-muted-foreground"
                          >
                            No time entries logged for this week.
                          </td>
                        </tr>
                      ) : (
                        detail.summaryRows.map((row) => (
                          <tr key={row.key} className="hover:bg-muted/20">
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "size-2 shrink-0 rounded-full",
                                    getProjectDotClass(row.projectColor)
                                  )}
                                />
                                <div className="min-w-0">
                                  <div className="truncate font-medium text-foreground">
                                    {row.projectName}
                                  </div>
                                  {row.taskName && (
                                    <div className="truncate text-xs text-muted-foreground">
                                      {row.taskName}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            {row.daySeconds.map((secs, i) => (
                              <td
                                key={detail.weekDates[i]}
                                className={cn(
                                  "px-2 py-2.5 text-center font-mono text-xs tabular-nums",
                                  secs > 0
                                    ? "text-foreground"
                                    : "text-muted-foreground/40"
                                )}
                              >
                                {secs > 0 ? formatDurationHM(secs) : "—"}
                              </td>
                            ))}
                            <td className="px-3 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-foreground">
                              {formatDurationHM(row.totalSeconds)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {detail.summaryRows.length > 0 && (
                      <tfoot>
                        <tr className="border-t border-border bg-muted/40 font-semibold">
                          <td className="px-3 py-2 text-xs text-foreground">
                            Total
                          </td>
                          {detail.dayTotals.map((secs, i) => (
                            <td
                              key={detail.weekDates[i]}
                              className={cn(
                                "px-2 py-2 text-center font-mono text-xs tabular-nums",
                                secs > 0
                                  ? "text-foreground"
                                  : "text-muted-foreground/40"
                              )}
                            >
                              {secs > 0 ? formatDurationHM(secs) : "—"}
                            </td>
                          ))}
                          <td className="px-3 py-2 text-right font-mono text-xs font-semibold tabular-nums text-foreground">
                            {formatDurationHM(detail.totalSeconds)}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </section>

              {/* Daily Entries */}
              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Daily Entries
                </h3>
                {detail.entriesByDate.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                    No individual entries recorded.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {detail.entriesByDate.map((group) => (
                      <div
                        key={group.localDate}
                        className="overflow-hidden rounded-lg border border-border"
                      >
                        <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2 text-xs font-semibold">
                          <span className="text-foreground">
                            {formatLongDate(group.localDate)}
                          </span>
                          <span className="font-mono tabular-nums text-muted-foreground">
                            {formatDurationHM(group.totalSeconds)}
                          </span>
                        </div>
                        <ul className="divide-y divide-border">
                          {group.entries.map((entry) => {
                            const timeRange =
                              entry.startAt && entry.endAt
                                ? `${formatTimeOnly(entry.startAt, entry.timeZone)} – ${formatTimeOnly(entry.endAt, entry.timeZone)}`
                                : entry.source === "timer"
                                  ? "Timer"
                                  : "Manual";
                            return (
                              <li
                                key={entry.id}
                                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
                              >
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2 text-sm">
                                    <span
                                      className={cn(
                                        "size-2 shrink-0 rounded-full",
                                        getProjectDotClass(entry.projectColor)
                                      )}
                                    />
                                    <span className="font-medium text-foreground">
                                      {entry.projectName}
                                    </span>
                                    {entry.taskName && (
                                      <span className="text-muted-foreground">
                                        · {entry.taskName}
                                      </span>
                                    )}
                                    {entry.billable ? (
                                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0 text-[11px] font-medium text-emerald-700">
                                        Billable
                                      </span>
                                    ) : (
                                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0 text-[11px] font-medium text-slate-600">
                                        Non-billable
                                      </span>
                                    )}
                                    {entry.hasOverlap && (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0 text-[11px] font-medium text-amber-800">
                                        <AlertTriangle className="size-3" />
                                        Overlap
                                      </span>
                                    )}
                                    {entry.needsReview && (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2 py-0 text-[11px] font-medium text-orange-800">
                                        Needs review
                                      </span>
                                    )}
                                  </div>
                                  {entry.description && (
                                    <p className="text-xs text-muted-foreground">
                                      {entry.description}
                                    </p>
                                  )}
                                  {entry.overlapAckNote && (
                                    <p className="text-xs text-amber-700">
                                      Overlap note: {entry.overlapAckNote}
                                    </p>
                                  )}
                                </div>
                                <div className="flex shrink-0 items-center gap-3 text-right sm:flex-col sm:items-end sm:gap-0.5">
                                  <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                                    {formatDurationHM(entry.durationSeconds)}
                                  </span>
                                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                    <Clock className="size-3" />
                                    {timeRange}
                                  </span>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Approval History Timeline */}
              <section className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <History className="size-4 text-muted-foreground" />
                  Approval History
                </h3>
                {detail.events.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No approval events recorded yet.
                  </p>
                ) : (
                  <ol className="space-y-2.5 rounded-lg border border-border bg-muted/20 p-4">
                    {detail.events.map((ev) => {
                      const meta = getEventMeta(ev.action);
                      return (
                        <li key={ev.id} className="flex items-start gap-3 text-xs">
                          <span
                            className={cn(
                              "mt-1 size-2 shrink-0 rounded-full",
                              meta.dotClass
                            )}
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span>
                                <span className="font-semibold text-foreground">
                                  {meta.label}
                                </span>{" "}
                                <span className="text-muted-foreground">
                                  by {ev.actorName}
                                </span>
                                <span className="ml-2 font-mono text-[11px] text-muted-foreground">
                                  ({formatDurationHM(ev.totalSeconds)})
                                </span>
                              </span>
                              <span className="text-[11px] text-muted-foreground">
                                {formatDateTime(ev.createdAt)}
                              </span>
                            </div>
                            {ev.comment && (
                              <p className="rounded-md border border-border bg-background px-2.5 py-1.5 whitespace-pre-wrap text-foreground">
                                {ev.comment}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>

              {/* Rejection Reason Input (Pending & allowed to decide) */}
              {detail.status === "submitted" && detail.canDecide && (
                <section className="space-y-1.5">
                  <Label htmlFor="rejection-reason" className="text-sm font-medium">
                    Rejection Reason{" "}
                    <span className="font-normal text-muted-foreground">
                      (required when rejecting)
                    </span>
                  </Label>
                  <Textarea
                    id="rejection-reason"
                    placeholder="Explain what needs to be corrected before resubmitting (min 5 characters)..."
                    value={comment}
                    onChange={(e) => {
                      setComment(e.target.value);
                      if (actionError) setActionError(null);
                    }}
                    disabled={submittingAction !== null}
                    rows={3}
                  />
                </section>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-t border-border bg-muted/40 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={submittingAction !== null}
          >
            Close
          </Button>

          {detail && detail.status === "submitted" && detail.canDecide && (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
              <Button
                type="button"
                variant="outline"
                onClick={handleReject}
                disabled={submittingAction !== null}
                className="border-rose-300 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
              >
                {submittingAction === "reject" ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <XCircle className="mr-1.5 size-4" />
                )}
                Reject
              </Button>
              <Button
                type="button"
                onClick={handleApprove}
                disabled={submittingAction !== null}
                className="bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {submittingAction === "approve" ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-1.5 size-4" />
                )}
                Approve Timesheet
              </Button>
            </div>
          )}

          {detail && detail.status === "approved" && detail.canReopen && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                handleOpenChange(false);
                onRequestReopen(detail);
              }}
              className="border-amber-300 text-amber-800 hover:bg-amber-50 hover:text-amber-900"
            >
              <RotateCcw className="mr-1.5 size-4" />
              Reopen Timesheet
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
