"use client";

import * as React from "react";
import { toast } from "sonner";
import { CalendarPlus, Trash2, Unlock } from "lucide-react";
import type { Holiday } from "@/db/schema";
import { apiJson } from "@/lib/api-client";
import { formatDateDDMMYYYY } from "@/lib/time";
import type { DayOverrideRow } from "@/server/workspaces/holidays";
import type { MemberRow } from "@/server/workspaces/service";
import {
  AddHolidayDialog,
  UnlockDateDialog,
} from "@/components/members/holiday-dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface HolidaysTabProps {
  slug: string;
  members: MemberRow[];
  holidays: Holiday[];
  overrides: DayOverrideRow[];
  onChanged: () => Promise<void>;
}

export function HolidaysTab({
  slug,
  members,
  holidays,
  overrides,
  onChanged,
}: HolidaysTabProps) {
  const [isSaving, setIsSaving] = React.useState(false);
  const [holidayOpen, setHolidayOpen] = React.useState(false);
  const [overrideOpen, setOverrideOpen] = React.useState(false);
  const [overrideDate, setOverrideDate] = React.useState("");
  const [lockOverrideDate, setLockOverrideDate] = React.useState(false);
  const [confirmHoliday, setConfirmHoliday] = React.useState<Holiday | null>(
    null
  );
  const [confirmOverride, setConfirmOverride] =
    React.useState<DayOverrideRow | null>(null);

  const activeMembers = members.filter((m) => m.status === "active");

  const runMutation = async (fn: () => Promise<void>, successMsg: string) => {
    setIsSaving(true);
    try {
      await fn();
      toast.success(successMsg);
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setIsSaving(false);
    }
  };

  const openOverride = (date: string, lockDate = false) => {
    setOverrideDate(date);
    setLockOverrideDate(lockDate);
    setOverrideOpen(true);
  };

  const initialOverrideUsers = overrides
    .filter((o) => o.overrideDate === overrideDate)
    .map((o) => o.userId);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="shrink-0 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
        <strong>Rule:</strong> Every Saturday/Sunday and public holiday below is{" "}
        <strong>locked by default</strong>. Use <strong>Allow Employees</strong> or{" "}
        <strong>+ Unlock Weekend / Date</strong> to enable specific employees only.
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 md:grid md:grid-rows-2">
        {/* Company Public Holidays */}
        <div className="flex min-h-0 flex-col">
          <Card className="flex max-h-full flex-col overflow-hidden">
            <CardHeader className="flex shrink-0 flex-row items-center justify-between border-b border-border py-3">
              <CardTitle className="text-sm font-semibold">
                Company Public Holidays ({holidays.length})
              </CardTitle>
              <Button size="sm" variant="outline" onClick={() => setHolidayOpen(true)}>
                <CalendarPlus className="mr-1.5 size-3.5" />
                Add Holiday
              </Button>
            </CardHeader>
            <CardContent className="flex min-h-0 flex-1 flex-col p-0">
              {holidays.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No public holidays added yet.
                </div>
              ) : (
                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="w-full caption-bottom text-sm">
                    <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Holiday Name</TableHead>
                    <TableHead>Default</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {holidays.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell className="font-mono text-xs">
                        {formatDateDDMMYYYY(h.holidayDate)}
                      </TableCell>
                      <TableCell className="font-medium">{h.name}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className="border-amber-300 bg-amber-50 text-amber-800"
                        >
                          Locked
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openOverride(h.holidayDate, true)}
                          >
                            <Unlock className="mr-1.5 size-3.5" />
                            Allow Employees
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isSaving}
                            title="Delete holiday"
                            onClick={() => setConfirmHoliday(h)}
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </table>
            </div>
          )}
            </CardContent>
          </Card>
        </div>

        {/* Active Per-Employee Overrides */}
        <div className="flex min-h-0 flex-col">
          <Card className="flex max-h-full flex-col overflow-hidden">
            <CardHeader className="flex shrink-0 flex-row items-center justify-between border-b border-border py-3">
              <CardTitle className="text-sm font-semibold">
                Unlocked Holidays &amp; Weekends ({overrides.length})
              </CardTitle>
              <Button
                size="sm"
                onClick={() => openOverride(new Date().toISOString().slice(0, 10))}
              >
                <Unlock className="mr-1.5 size-3.5" />
                Unlock Weekend / Date
              </Button>
            </CardHeader>
            <CardContent className="flex min-h-0 flex-1 flex-col p-0">
              {overrides.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No employee overrides active. Weekends and holidays are locked for everyone.
                </div>
              ) : (
                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="w-full caption-bottom text-sm">
                    <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Allowed By</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overrides.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono text-xs">
                        {formatDateDDMMYYYY(o.overrideDate)}
                      </TableCell>
                      <TableCell className="font-medium">{o.userName}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {o.reason || "—"}
                      </TableCell>
                      <TableCell className="text-xs">{o.allowedByName}</TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSaving}
                          onClick={() => setConfirmOverride(o)}
                        >
                          Revoke
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </table>
            </div>
          )}
            </CardContent>
          </Card>
        </div>
      </div>

      <AddHolidayDialog
        key={`holiday-${holidayOpen}`}
        slug={slug}
        open={holidayOpen}
        onOpenChange={setHolidayOpen}
        onSaved={onChanged}
      />

      <UnlockDateDialog
        key={`override-${overrideOpen}-${overrideDate}-${lockOverrideDate}`}
        slug={slug}
        open={overrideOpen}
        onOpenChange={setOverrideOpen}
        initialDate={overrideDate}
        lockDate={lockOverrideDate}
        initialUserIds={initialOverrideUsers}
        activeMembers={activeMembers}
        onSaved={onChanged}
      />

      <ConfirmDialog
        open={confirmHoliday !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmHoliday(null);
        }}
        title="Delete holiday?"
        description={`Delete "${confirmHoliday?.name ?? ""}" (${confirmHoliday ? formatDateDDMMYYYY(confirmHoliday.holidayDate) : ""})? Employees will be able to log hours on this date unless it is a weekend.`}
        confirmLabel="Delete"
        confirmVariant="destructive"
        isPending={isSaving}
        onConfirm={async () => {
          if (!confirmHoliday) return;
          const target = confirmHoliday;
          await runMutation(
            () =>
              apiJson(`/api/w/${slug}/holidays/${target.id}`, {
                method: "DELETE",
              }),
            `Removed "${target.name}".`
          );
          setConfirmHoliday(null);
        }}
      />

      <ConfirmDialog
        open={confirmOverride !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmOverride(null);
        }}
        title="Revoke override?"
        description={`Revoke ${confirmOverride?.userName ?? ""}'s permission to log hours on ${confirmOverride ? formatDateDDMMYYYY(confirmOverride.overrideDate) : ""}?`}
        confirmLabel="Revoke"
        confirmVariant="destructive"
        isPending={isSaving}
        onConfirm={async () => {
          if (!confirmOverride) return;
          const target = confirmOverride;
          await runMutation(
            () =>
              apiJson(`/api/w/${slug}/day-overrides/${target.id}`, {
                method: "DELETE",
              }),
            `Revoked override for ${target.userName}.`
          );
          setConfirmOverride(null);
        }}
      />
    </div>
  );
}
