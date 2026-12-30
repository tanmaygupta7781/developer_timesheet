"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Loader2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { RunningTimerBanner } from "@/components/approvals/running-timer-banner";
import type { ActiveTimerBannerData } from "@/components/approvals/types";
import {
  buildReportQueryString,
  formatDateRangeLabel,
  formatReportHours,
  getPresetDateRange,
  type ReportBillableFilter,
  type ReportData,
  type ReportDatePreset,
  type ReportFilterOptions,
  type ReportFilterState,
} from "@/components/reports/types";

interface ReportsViewProps {
  slug: string;
  filters: ReportFilterState;
  options: ReportFilterOptions;
  data: ReportData;
  activeTimer: ActiveTimerBannerData | null;
}

const STATUS_BADGE: Record<
  "open" | "submitted" | "approved" | "rejected",
  { label: string; className: string }
> = {
  approved: {
    label: "Approved",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  submitted: {
    label: "Submitted",
    className: "border-blue-200 bg-blue-50 text-blue-600",
  },
  open: {
    label: "Open",
    className: "border-slate-200 bg-slate-50 text-slate-700",
  },
  rejected: {
    label: "Rejected",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
};

const selectClassName =
  "h-10 appearance-none rounded-lg border border-border bg-background pl-3.5 pr-9 text-sm text-foreground shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition-colors hover:border-slate-300 focus-visible:border-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/20 disabled:opacity-60";

export function ReportsView({
  slug,
  filters,
  options,
  data,
  activeTimer,
}: ReportsViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [banner, setBanner] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    if (!banner || banner.type !== "success") return;
    const id = window.setTimeout(() => setBanner(null), 5000);
    return () => window.clearTimeout(id);
  }, [banner]);

  function applyFilters(patch: Partial<ReportFilterState>) {
    const next: ReportFilterState = {
      ...filters,
      ...patch,
      page: patch.page ?? 1,
    };
    const qs = buildReportQueryString(next);
    startTransition(() => {
      router.replace(`/w/${slug}/reports${qs ? `?${qs}` : ""}`, {
        scroll: false,
      });
    });
  }

  function handlePresetChange(value: string) {
    const preset = value as ReportDatePreset;
    if (preset === "custom") {
      applyFilters({ preset: "custom" });
      return;
    }
    const range = getPresetDateRange(preset);
    applyFilters({ preset, from: range.from, to: range.to });
  }

  const exportQuery = buildReportQueryString({
    slug,
    preset: filters.preset,
    from: filters.from,
    to: filters.to,
    projectId: filters.projectId,
    userId: filters.userId,
    billable: filters.billable,
    status: filters.status,
  });

  const currentRangeLabel = formatDateRangeLabel(filters.from, filters.to);
  const { totals } = data;

  return (
    <div className="mx-auto w-full  space-y-5 px-5 py-5 sm:px-6 lg:px-8 lg:py-6">
      {/* Live Running Timer Banner (shown when user has an active timer) */}
      {activeTimer && (
        <RunningTimerBanner
          slug={slug}
          timer={activeTimer}
          onStopped={() => {
            setBanner({
              type: "success",
              message: "Timer stopped and saved to your timesheet.",
            });
            router.refresh();
          }}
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

      {/* Header Row */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Reports &amp; CSV Export
          </h1>
          <p className="text-sm text-muted-foreground">{options.scopeLabel}</p>
        </div>

        <a
          href={`/api/reports/export?${exportQuery}`}
          download
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
        >
          Download CSV
        </a>
      </header>

      {/* Filter Bar Card */}
      <section
        aria-label="Report filters"
        className="space-y-3 rounded-xl border border-border bg-background px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.02)]"
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Date Range Dropdown */}
            <div className="relative">
              <select
                aria-label="Date range"
                value={filters.preset}
                onChange={(e) => handlePresetChange(e.target.value)}
                disabled={isPending}
                className={selectClassName}
              >
                <option value="this_month">
                  {filters.preset === "this_month"
                    ? currentRangeLabel
                    : `This Month (${formatDateRangeLabel(
                      getPresetDateRange("this_month").from,
                      getPresetDateRange("this_month").to
                    )})`}
                </option>
                <option value="last_month">
                  {filters.preset === "last_month"
                    ? currentRangeLabel
                    : "Last Month"}
                </option>
                <option value="this_week">
                  {filters.preset === "this_week"
                    ? currentRangeLabel
                    : "This Week"}
                </option>
                <option value="last_week">
                  {filters.preset === "last_week"
                    ? currentRangeLabel
                    : "Last Week"}
                </option>
                <option value="last_30_days">
                  {filters.preset === "last_30_days"
                    ? currentRangeLabel
                    : "Last 30 Days"}
                </option>
                <option value="this_year">
                  {filters.preset === "this_year"
                    ? currentRangeLabel
                    : "This Year"}
                </option>
                <option value="custom">
                  {filters.preset === "custom"
                    ? currentRangeLabel
                    : "Custom Range..."}
                </option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
            </div>

            {/* Project Filter */}
            <div className="relative">
              <select
                aria-label="Project filter"
                value={filters.projectId}
                onChange={(e) => applyFilters({ projectId: e.target.value })}
                disabled={isPending}
                className={selectClassName}
              >
                <option value="">All Projects</option>
                {options.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.archived ? " (Archived)" : ""}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
            </div>

            {/* Member Filter (hidden for Member role) */}
            {options.showMemberFilter && (
              <div className="relative">
                <select
                  aria-label="Member filter"
                  value={filters.userId}
                  onChange={(e) => applyFilters({ userId: e.target.value })}
                  disabled={isPending}
                  className={selectClassName}
                >
                  <option value="">All Members</option>
                  {options.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
            )}

            {/* Billable Filter */}
            <div className="relative hidden">
              <select
                aria-label="Billable filter"
                value={filters.billable}
                onChange={(e) =>
                  applyFilters({
                    billable: e.target.value as ReportBillableFilter,
                  })
                }
                disabled={isPending}
                className={selectClassName}
              >
                <option value="all">All Billable</option>
                <option value="billable">Billable</option>
                <option value="non_billable">Non-billable</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
            </div>

            {isPending && (
              <Loader2
                className="size-4 animate-spin text-blue-600"
                aria-label="Updating report"
              />
            )}
          </div>

          {/* Right KPI Strip */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-sm whitespace-nowrap">
            <span className="text-muted-foreground">Total:</span>
            <span className="font-mono font-bold tabular-nums text-foreground">
              {formatReportHours(totals.totalSeconds)}
            </span>
            <span className="px-0.5 text-muted-foreground">·</span>
            <span className="text-muted-foreground">Billable:</span>
            <span className="font-mono font-bold tabular-nums text-emerald-600">
              {formatReportHours(totals.billableSeconds)} ({totals.billablePercent}%)
            </span>
          </div>
        </div>

        {/* Custom From / To Date Inputs (shown when Custom Range is selected) */}
        {filters.preset === "custom" && (
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3 text-sm">
            <label className="flex items-center gap-2 text-muted-foreground">
              <span>From</span>
              <input
                type="date"
                value={filters.from}
                max={filters.to}
                onChange={(e) => {
                  if (e.target.value) {
                    applyFilters({ preset: "custom", from: e.target.value });
                  }
                }}
                disabled={isPending}
                className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus-visible:border-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/20"
              />
            </label>
            <label className="flex items-center gap-2 text-muted-foreground">
              <span>To</span>
              <input
                type="date"
                value={filters.to}
                min={filters.from}
                onChange={(e) => {
                  if (e.target.value) {
                    applyFilters({ preset: "custom", to: e.target.value });
                  }
                }}
                disabled={isPending}
                className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus-visible:border-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/20"
              />
            </label>
          </div>
        )}
      </section>

      {/* Report Table Card */}
      <div
        className={cn(
          "overflow-hidden rounded-xl border border-border bg-background shadow-[0_1px_2px_rgba(15,23,42,0.02)] transition-opacity",
          isPending && "opacity-70"
        )}
      >
        <div className="max-h-[500px] overflow-x-auto overflow-y-auto ">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="border-b border-border bg-muted/20 text-left">
                <th className="px-5 py-3.5 font-medium text-muted-foreground">
                  Member
                </th>
                <th className="px-5 py-3.5 font-medium text-muted-foreground">
                  Project
                </th>
                <th className="px-5 py-3.5 font-medium text-muted-foreground">
                  Task
                </th>
                <th className="px-5 py-3.5 font-medium text-muted-foreground">
                  Hours
                </th>
                <th className="px-5 py-3.5 font-medium text-muted-foreground">
                  Billable
                </th>
                <th className="px-5 py-3.5 font-medium text-muted-foreground">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.summaryRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-sm text-muted-foreground"
                  >
                    No time entries match the selected filters.
                  </td>
                </tr>
              ) : (
                data.summaryRows.map((row) => {
                  const badge = STATUS_BADGE[row.status];
                  return (
                    <tr
                      key={row.key}
                      className="transition-colors hover:bg-muted/30"
                    >
                      <td className="px-5 py-4 font-semibold whitespace-nowrap text-foreground">
                        {row.memberName}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-foreground">
                        {row.projectName}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-foreground">
                        {row.taskName ?? "—"}
                      </td>
                      <td className="px-5 py-4 font-mono whitespace-nowrap tabular-nums text-foreground">
                        {formatReportHours(row.totalSeconds)}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-foreground">
                        {row.billable ? "Yes" : "No"}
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
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
