"use client";

import * as React from "react";
import { toast } from "sonner";
import { apiJson } from "@/lib/api-client";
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
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";

interface ResetPasswordDialogProps {
  slug: string;
  member: MemberRow | null;
  onClose: () => void;
}

export function ResetPasswordDialog({
  slug,
  member,
  onClose,
}: ResetPasswordDialogProps) {
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setError(null);
    setIsSaving(true);

    try {
      await apiJson(`/api/w/${slug}/members/${member.membershipId}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "resetPassword",
          userId: member.userId,
          password,
        }),
      });
      toast.success(`Password updated for ${member.name}.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset password.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={member !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Reset Password</DialogTitle>
          <DialogDescription>
            Set a new temporary password for{" "}
            <span className="font-medium text-foreground">{member?.name}</span>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="reset-pwd">New Temporary Password</Label>
            <PasswordInput
              id="reset-pwd"
              name="new-temp-password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              minLength={8}
              required
              disabled={isSaving}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Updating..." : "Update Password"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
