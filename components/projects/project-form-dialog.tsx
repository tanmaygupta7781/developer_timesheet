"use client";

import * as React from "react";
import { toast } from "sonner";
import type { ProjectWithTasks } from "@/lib/types/catalog";
import { apiJson } from "@/lib/api-client";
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

interface ProjectFormDialogProps {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingProject: ProjectWithTasks | null;
  onSaved: () => Promise<void>;
}

export function ProjectFormDialog({
  slug,
  open,
  onOpenChange,
  editingProject,
  onSaved,
}: ProjectFormDialogProps) {
  const [name, setName] = React.useState(editingProject?.name ?? "");
  const [code, setCode] = React.useState(editingProject?.code ?? "");
  const [clientName, setClientName] = React.useState(
    editingProject?.clientName ?? ""
  );
  const [billableDefault, setBillableDefault] = React.useState(
    editingProject?.billableDefault ?? true
  );
  const [error, setError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);

    try {
      if (editingProject) {
        await apiJson(`/api/w/${slug}/projects/${editingProject.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name,
            code,
            clientName,
            billableDefault,
            expectedVersion: editingProject.version,
          }),
        });
        toast.success("Project updated.");
      } else {
        const body = JSON.stringify({ name, code, clientName, billableDefault });
        await apiJson(`/api/w/${slug}/projects`, { method: "POST", body });
        toast.success("Project created.");
      }

      onOpenChange(false);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save project.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editingProject ? "Edit Project" : "New Project"}
          </DialogTitle>
          <DialogDescription>
            {editingProject
              ? "Update project details. Existing time entries keep their own billable flag."
              : "Create a project for employees to track time against."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="proj-name">Project Name</Label>
            <Input
              id="proj-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Enabled Services"
              required
              disabled={isSaving}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="proj-code">Code (optional)</Label>
              <Input
                id="proj-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. ENS"
                maxLength={12}
                className="font-mono"
                disabled={isSaving}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proj-client">Client Name (optional)</Label>
              <Input
                id="proj-client"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. AndorTech"
                disabled={isSaving}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={billableDefault}
              onChange={(e) => setBillableDefault(e.target.checked)}
              className="size-4 rounded border-border"
              disabled={isSaving}
            />
            Billable by default
          </label>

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
                : editingProject
                ? "Save Changes"
                : "Create Project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
