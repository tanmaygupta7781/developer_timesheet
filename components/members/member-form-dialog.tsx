"use client";

import * as React from "react";
import { toast } from "sonner";
import { apiJson } from "@/lib/api-client";
import type { Role } from "@/lib/permissions";
import type { MemberRow } from "@/lib/types/members";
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
import { PasswordInput } from "@/components/ui/password-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface MemberFormDialogProps {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingMember: MemberRow | null;
  approverCandidates: MemberRow[];
  onSaved: () => Promise<void>;
}

export function MemberFormDialog({
  slug,
  open,
  onOpenChange,
  editingMember,
  approverCandidates,
  onSaved,
}: MemberFormDialogProps) {
  const [name, setName] = React.useState(editingMember?.name ?? "");
  const [email, setEmail] = React.useState(editingMember?.email ?? "");
  const [password, setPassword] = React.useState("");
  const [isManager, setIsManager] = React.useState(
    editingMember?.roles.includes("manager") ?? false
  );
  const [isAdmin, setIsAdmin] = React.useState(
    editingMember?.roles.includes("admin") ?? false
  );
  const [approverId, setApproverId] = React.useState(
    editingMember?.approverMembershipId ?? ""
  );
  const [error, setError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);

    const roles: Role[] = ["member"];
    if (isManager) roles.push("manager");
    if (isAdmin) roles.push("admin");

    try {
      if (editingMember) {
        await apiJson(`/api/w/${slug}/members/${editingMember.membershipId}`, {
          method: "PATCH",
          body: JSON.stringify({
            roles,
            approverMembershipId: approverId || null,
            expectedVersion: editingMember.version,
          }),
        });
        toast.success("Member updated.");
      } else {
        await apiJson(`/api/w/${slug}/members`, {
          method: "POST",
          body: JSON.stringify({
            name,
            email,
            roles,
            approverMembershipId: approverId || null,
            password,
          }),
        });
        toast.success("Member added.");
      }

      onOpenChange(false);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save member.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editingMember ? `Edit Member — ${editingMember.name}` : "Add Member"}
          </DialogTitle>
          <DialogDescription>
            {editingMember
              ? "Update workspace roles and assigned approver."
              : "Create an employee account with a temporary password."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          {!editingMember && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="m-name">Full Name</Label>
                <Input
                  id="m-name"
                  name="new-member-name"
                  autoComplete="off"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Priya Nair"
                  required
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="m-email">Email</Label>
                <Input
                  id="m-email"
                  name="new-member-email"
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="priya@andortech.com"
                  required
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="m-password">Temporary Password</Label>
                <PasswordInput
                  id="m-password"
                  name="new-member-password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  minLength={8}
                  required
                  disabled={isSaving}
                />
              </div>
            </>
          )}

          <div className="space-y-2">
            <Label>Roles</Label>
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-1.5 text-muted-foreground">
                <input type="checkbox" checked disabled className="size-4" />
                member (always required)
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={isManager}
                  onChange={(e) => setIsManager(e.target.checked)}
                  disabled={isSaving}
                  className="size-4"
                />
                manager
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={isAdmin}
                  onChange={(e) => setIsAdmin(e.target.checked)}
                  disabled={isSaving}
                  className="size-4"
                />
                admin
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-approver">Approver (Manager / Admin)</Label>
            <Select
              value={approverId || "__none__"}
              onValueChange={(value) =>
                setApproverId(value === "__none__" ? "" : (value ?? ""))
              }
              disabled={isSaving}
            >
              <SelectTrigger id="m-approver" className="w-full">
                <SelectValue placeholder="No specific approver (any admin)">
                  {(value) => {
                    if (!value || value === "__none__") {
                      return "No specific approver (any admin)";
                    }
                    const found = approverCandidates.find(
                      (c) => c.membershipId === value
                    );
                    if (!found) return "No specific approver (any admin)";
                    return `${found.name} (${found.roles
                      .filter((r) => r !== "member")
                      .join(", ")})`;
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">
                  No specific approver (any admin)
                </SelectItem>
                {approverCandidates
                  .filter((c) => c.membershipId !== editingMember?.membershipId)
                  .map((c) => (
                    <SelectItem key={c.membershipId} value={c.membershipId}>
                      {c.name} ({c.roles.filter((r) => r !== "member").join(", ")})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving
                ? "Saving..."
                : editingMember
                ? "Save Changes"
                : "Create Member"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
