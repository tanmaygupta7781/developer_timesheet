"use client";

import * as React from "react";
import { toast } from "sonner";
import { apiJson } from "@/lib/api-client";
import { formatDateDDMMYYYY } from "@/lib/time";
import type { MemberRow } from "@/server/workspaces/service";
import { Button } from "@/components/ui/button";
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

export function AddHolidayDialog({
  slug,
  open,
  onOpenChange,
  onSaved,
}: {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void>;
}) {
  const [holidayDate, setHolidayDate] = React.useState("");
  const [name, setName] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      await apiJson(`/api/w/${slug}/holidays`, {
        method: "POST",
        body: JSON.stringify({ holidayDate, name }),
      });
      toast.success("Holiday added.");
      onOpenChange(false);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add holiday.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Add Public Holiday</DialogTitle>
          <DialogDescription>
            Employees are blocked from logging hours on this date unless unlocked.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="h-date">Date</Label>
            <Input
              id="h-date"
              type="date"
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
              required
              disabled={isSaving}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="h-name">Holiday Name</Label>
            <Input
              id="h-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Republic Day"
              required
              disabled={isSaving}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving..." : "Add Holiday"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UnlockDateDialog({
  slug,
  open,
  onOpenChange,
  initialDate,
  lockDate = false,
  initialUserIds,
  activeMembers,
  onSaved,
}: {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialDate: string;
  lockDate?: boolean;
  initialUserIds: string[];
  activeMembers: MemberRow[];
  onSaved: () => Promise<void>;
}) {
  const [overrideDate, setOverrideDate] = React.useState(initialDate);
  const [userIds, setUserIds] = React.useState<string[]>(initialUserIds);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const toggleUser = (userId: string) =>
    setUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );

  const allSelected =
    activeMembers.length > 0 &&
    activeMembers.every((m) => userIds.includes(m.userId));

  const toggleAll = () =>
    setUserIds(allSelected ? [] : activeMembers.map((m) => m.userId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      await apiJson(`/api/w/${slug}/day-overrides`, {
        method: "PUT",
        body: JSON.stringify({ overrideDate, userIds, reason }),
      });
      toast.success("Date overrides updated.");
      onOpenChange(false);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save overrides.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Unlock Date for Selected Employees</DialogTitle>
          <DialogDescription>
            Pick a holiday or weekend date and check only allowed employees.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="ov-date">
              {lockDate ? "Holiday Date" : "Date (Holiday or Sat/Sun)"}
            </Label>
            {lockDate ? (
              <div className="flex h-9 items-center rounded-md border border-input bg-muted/50 px-3 font-mono text-sm text-foreground">
                {formatDateDDMMYYYY(overrideDate)}
              </div>
            ) : (
              <Input
                id="ov-date"
                type="date"
                value={overrideDate}
                onChange={(e) => setOverrideDate(e.target.value)}
                required
                disabled={isSaving}
              />
            )}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Allowed Employees</Label>
              {activeMembers.length > 0 && (
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    className="size-3.5"
                    disabled={isSaving}
                  />
                  Select all ({userIds.length}/{activeMembers.length})
                </label>
              )}
            </div>
            <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {activeMembers.map((m) => (
                <label
                  key={m.userId}
                  className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs hover:bg-accent/50"
                >
                  <input
                    type="checkbox"
                    checked={userIds.includes(m.userId)}
                    onChange={() => toggleUser(m.userId)}
                    className="size-4"
                    disabled={isSaving}
                  />
                  <span className="font-medium">{m.name}</span>
                  <span className="text-muted-foreground">({m.email})</span>
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ov-reason">Reason (optional)</Label>
            <Input
              id="ov-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Production release support"
              disabled={isSaving}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving..." : "Save Overrides"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
