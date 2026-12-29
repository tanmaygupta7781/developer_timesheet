"use client";

import * as React from "react";
import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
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
import {
  formatDurationHM,
  formatWeekRange,
} from "@/components/approvals/types";
import { reopenTimesheetAction } from "@/app/w/[slug]/approvals/actions";

export interface ReopenTarget {
  timesheetId: string;
  memberName: string;
  weekStart: string;
  totalSeconds: number;
  version: number;
}

interface ReopenDialogProps {
  slug: string;
  target: ReopenTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReopened: (message: string) => void;
}

export function ReopenDialog({
  slug,
  target,
  open,
  onOpenChange,
  onReopened,
}: ReopenDialogProps) {
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setReason("");
      setError(null);
    }
    onOpenChange(nextOpen);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;

    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError("Please enter a reason for reopening (at least 5 characters).");
      return;
    }

    setError(null);
    setIsSubmitting(true);
    const res = await reopenTimesheetAction(
      slug,
      target.timesheetId,
      target.version,
      trimmed
    );
    setIsSubmitting(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    handleOpenChange(false);
    onReopened(
      `Reopened ${target.memberName}'s timesheet (${formatWeekRange(target.weekStart)}).`
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Reopen Approved Timesheet</DialogTitle>
            <DialogDescription>
              {target
                ? `${target.memberName} · ${formatWeekRange(target.weekStart, true)} · ${formatDurationHM(target.totalSeconds)}`
                : "Return this timesheet to Open status."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="reopen-reason">Reason for reopening</Label>
            <Textarea
              id="reopen-reason"
              placeholder="Explain why this approved week needs to be edited (min 5 characters)..."
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              disabled={isSubmitting}
              rows={3}
              required
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              ) : (
                <RotateCcw className="mr-1.5 size-4" />
              )}
              Reopen
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
