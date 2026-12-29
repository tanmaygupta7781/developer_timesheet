"use client";

import * as React from "react";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Pencil, Plus, X } from "lucide-react";
import type { ProjectWithTasks, TaskDTO } from "@/lib/types/catalog";
import { apiJson } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface TasksDrawerProps {
  slug: string;
  project: ProjectWithTasks | null;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function TasksDrawer({
  slug,
  project,
  canEdit,
  onClose,
  onChanged,
}: TasksDrawerProps) {
  const [newName, setNewName] = React.useState("");
  const [newRef, setNewRef] = React.useState("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editRef, setEditRef] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);
  const [confirmTask, setConfirmTask] = React.useState<TaskDTO | null>(null);

  if (!project) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setIsSaving(true);
    try {
      await apiJson(`/api/w/${slug}/tasks`, {
        method: "POST",
        body: JSON.stringify({
          projectId: project.id,
          name: newName,
          externalRef: newRef,
        }),
      });
      toast.success("Task added.");
      setNewName("");
      setNewRef("");
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add task.");
    } finally {
      setIsSaving(false);
    }
  }

  const handleSaveEdit = async (taskId: string) => {
    setIsSaving(true);
    try {
      const targetTask = project.tasks.find((t) => t.id === taskId);
      await apiJson(`/api/w/${slug}/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName,
          externalRef: editRef,
          expectedVersion: targetTask?.version,
        }),
      });
      toast.success("Task updated.");
      setEditingId(null);
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update task.");
    } finally {
      setIsSaving(false);
    }
  }

  const handleToggleArchive = async (task: TaskDTO) => {
    setIsSaving(true);
    try {
      await apiJson(`/api/w/${slug}/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "toggleArchive",
          expectedVersion: task.version,
        }),
      });
      toast.success(task.archivedAt ? "Task restored." : "Task archived.");
      setConfirmTask(null);
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update task.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/30" aria-hidden="true" />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">Tasks — {project.name}</h2>
            <p className="text-xs text-muted-foreground">
              {project.tasks.length} total tasks
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tasks drawer"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {canEdit && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Add Task
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAdd} className="space-y-2.5">
                  <Input
                    placeholder="Task name (e.g. Development)"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    required
                    disabled={isSaving}
                  />
                  <div className="flex gap-2">
                    <Input
                      placeholder="Ref (optional, e.g. ENS-12)"
                      value={newRef}
                      onChange={(e) => setNewRef(e.target.value)}
                      className="font-mono text-xs"
                      disabled={isSaving}
                    />
                    <Button type="submit" size="sm" disabled={isSaving}>
                      <Plus className="mr-1 size-3.5" />
                      Add
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <div className="divide-y divide-border rounded-xl border border-border">
            {project.tasks.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No tasks in this project yet.
              </div>
            ) : (
              project.tasks.map((task) =>
                editingId === task.id ? (
                  <div key={task.id} className="space-y-2 p-3">
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      disabled={isSaving}
                    />
                    <div className="flex gap-2">
                      <Input
                        value={editRef}
                        onChange={(e) => setEditRef(e.target.value)}
                        placeholder="Ref (optional)"
                        className="font-mono text-xs"
                        disabled={isSaving}
                      />
                      <Button
                        size="sm"
                        onClick={() => handleSaveEdit(task.id)}
                        disabled={isSaving}
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          "text-sm font-medium",
                          task.archivedAt && "line-through text-muted-foreground"
                        )}
                      >
                        {task.name}
                      </span>
                      {task.externalRef && (
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {task.externalRef}
                        </Badge>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Badge
                        variant={task.archivedAt ? "secondary" : "outline"}
                        className={cn(
                          !task.archivedAt &&
                            "border-emerald-300 bg-emerald-50 text-emerald-700"
                        )}
                      >
                        {task.archivedAt ? "Archived" : "Active"}
                      </Badge>

                      {canEdit && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Edit task"
                            onClick={() => {
                              setEditingId(task.id);
                              setEditName(task.name);
                              setEditRef(task.externalRef ?? "");
                            }}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isSaving}
                            title={
                              task.archivedAt ? "Restore task" : "Archive task"
                            }
                            onClick={() => setConfirmTask(task)}
                          >
                            {task.archivedAt ? (
                              <ArchiveRestore className="size-3.5" />
                            ) : (
                              <Archive className="size-3.5" />
                            )}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )
              )
            )}
          </div>
        </div>
      </aside>

      <ConfirmDialog
        open={confirmTask !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmTask(null);
        }}
        title={confirmTask?.archivedAt ? "Restore task?" : "Archive task?"}
        description={
          confirmTask?.archivedAt
            ? `Restore "${confirmTask.name}" back to active tasks?`
            : `Archive "${confirmTask?.name ?? ""}"? Existing time entries stay intact.`
        }
        confirmLabel={confirmTask?.archivedAt ? "Restore" : "Archive"}
        confirmVariant={confirmTask?.archivedAt ? "default" : "destructive"}
        isPending={isSaving}
        onConfirm={() =>
          confirmTask ? handleToggleArchive(confirmTask) : undefined
        }
      />
    </div>
  );
}
