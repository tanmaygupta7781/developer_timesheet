"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatDurationHM,
  formatWeekRange,
  type ActiveTimerBannerData,
  type ApprovalQueueRow,
  type ApprovalsOverview,
  type ApprovalTab,
  type ApprovalTimesheetStatus,
} from "@/components/approvals/types";
import { RunningTimerBanner } from "@/components/approvals/running-timer-banner";
import { ReviewDialog } from "@/components/approvals/review-dialog";
import {
  ReopenDialog,
  type ReopenTarget,
} from "@/components/approvals/reopen-dialog";

interface ApprovalsViewProps {
  slug: string;
  overview: ApprovalsOverview;
  activeTimer: ActiveTimerBannerData | null;
}

const STATUS_BADGE: Record<
  ApprovalTimesheetStatus,
  { label: string; className: string }
> = {
  open: {
    label: "Open",
    className: "border-slate-200 bg-slate-50 text-slate-700",
  },
  submitted: {
    label: "Submitted",
    className: "border-blue-200 bg-blue-50 text-blue-600",
  },
  approved: {
    label: "Approved",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  rejected: {
    label: "Rejected",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
};

export function ApprovalsView({
  slug,
  overview,
  activeTimer,
}: ApprovalsViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<ApprovalTab>("pending");
  const [reviewTimesheetId, setReviewTimesheetId] = React.useState<string | null>(
    null
  );
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const [reopenTarget, setReopenTarget] = React.useState<ReopenTarget | null>(
    null
  );
  const [reopenOpen, setReopenOpen] = React.useState(false);
  const [banner, setBanner] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    if (!banner || banner.type !== "success") return;
    const id = window.setTimeout(() => setBanner(null), 5000);
    return () => window.clearTimeout(id);
  }, [banner]);

  const rows: ApprovalQueueRow[] = overview[activeTab];

  const tabs: Array<{ id: ApprovalTab; label: string; count: number }> = [
    { id: "pending", label: "Pending", count: overview.counts.pending },
    { id: "approved", label: "Approved", count: overview.counts.approved },
    { id: "rejected", label: "Rejected", count: overview.counts.rejected },
  ];

  function openReview(timesheetId: string) {
    setReviewTimesheetId(timesheetId);
    setReviewOpen(true);
  }

  function openReopen(row: ReopenTarget) {
    setReopenTarget(row);
    setReopenOpen(true);
  }

  function handleSuccess(message: string) {
    setBanner({ type: "success", message });
    router.refresh();
  }

  return (
    <div className="mx-auto w-full space-y-5 px-5 py-5 sm:px-6 lg:px-8 lg:py-6">
      {/* Live Running Timer Banner (shown when signed-in user has an active timer) */}
      {activeTimer && (
        <RunningTimerBanner
          slug={slug}
          timer={activeTimer}
          onStopped={() => handleSuccess("Timer stopped and saved to your timesheet.")}
          onError={(message) => setBanner({ type: "error", message })}
        />
      )}

      {/* Feedback Banner */}
      {banner && (
        <div
          role={banner.type === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm",
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          )}
        >
          <span className="flex items-center gap-2">
            {banner.type === "success" ? (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="size-4 shrink-0 text-rose-600" />
            )}
            <span>{banner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss message"
            className="rounded-md p-1 opacity-70 hover:opacity-100"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Page Heading */}
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Approvals
        </h1>
        <p className="text-sm text-muted-foreground">
          Managers see only direct reports. Admins see everyone (no
          self-approval unless sole admin).
        </p>
      </header>

      {/* Tabs Card */}
      <div
        role="tablist"
        aria-label="Approval status filter"
        className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-background p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.02)]"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "rounded-lg px-3.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40",
                isActive
                  ? "bg-blue-600 font-semibold text-white shadow-xs"
                  : "font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      {/* Queue Table Card */}
      <div className="overflow-hidden rounded-xl border border-border bg-background shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
        <div key={activeTab} className=" max-h-[min(60vh,500px)] overflow-x-auto overflow-y-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-20 bg-white">
              <tr className="border-b border-border text-left">
                <th className="px-5 py-3.5 font-medium text-muted-foreground">
                  Member
                </th>
                <th className="px-5 py-3.5 font-medium text-muted-foreground">
                  Week
                </th>
                <th className="px-5 py-3.5 font-medium text-muted-foreground">
                  Hours
                </th>
                <th className="px-5 py-3.5 font-medium text-muted-foreground">
                  Status
                </th>
                <th className="px-5 py-3.5 text-right font-medium text-muted-foreground">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-sm text-muted-foreground"
                  >
                    {activeTab === "pending" &&
                      "No timesheets are waiting for approval."}
                    {activeTab === "approved" &&
                      "No approved timesheets yet."}
                    {activeTab === "rejected" &&
                      "No rejected timesheets."}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const badge = STATUS_BADGE[row.status];
                  return (
                    <tr
                      key={row.timesheetId}
                      className="transition-colors hover:bg-muted/30"
                    >
                      <td className="px-5 py-4 font-semibold whitespace-nowrap text-foreground">
                        <span>{row.memberName}</span>
                        {row.isSelfTimesheet && (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            (You)
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-foreground">
                        {formatWeekRange(row.weekStart)}
                      </td>
                      <td className="px-5 py-4 font-mono whitespace-nowrap tabular-nums text-foreground">
                        {formatDurationHM(row.totalSeconds)}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold",
                            badge.className
                          )}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openReview(row.timesheetId)}
                            className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-semibold text-foreground shadow-[0_1px_1px_rgba(15,23,42,0.03)] transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                          >
                            Review
                          </button>
                          {activeTab === "approved" && row.canReopen && (
                            <button
                              type="button"
                              onClick={() =>
                                openReopen({
                                  timesheetId: row.timesheetId,
                                  memberName: row.memberName,
                                  weekStart: row.weekStart,
                                  totalSeconds: row.totalSeconds,
                                  version: row.version,
                                })
                              }
                              className="inline-flex h-9 items-center justify-center rounded-lg border border-amber-200 bg-background px-3.5 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40"
                            >
                              Reopen
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Modal */}
      <ReviewDialog
        key={`review-${reviewTimesheetId ?? "none"}`}
        slug={slug}
        timesheetId={reviewTimesheetId}
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        onActionComplete={handleSuccess}
        onRequestReopen={(detail) =>
          openReopen({
            timesheetId: detail.timesheetId,
            memberName: detail.memberName,
            weekStart: detail.weekStart,
            totalSeconds: detail.totalSeconds,
            version: detail.version,
          })
        }
      />

      {/* Reopen Modal */}
      <ReopenDialog
        key={`reopen-${reopenTarget?.timesheetId ?? "none"}`}
        slug={slug}
        target={reopenTarget}
        open={reopenOpen}
        onOpenChange={setReopenOpen}
        onReopened={handleSuccess}
      />
    </div>
  );
}
