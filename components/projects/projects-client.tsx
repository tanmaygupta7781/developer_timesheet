"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Archive,
  ArchiveRestore,
  FolderKanban,
  ListTodo,
  Pencil,
  Plus,
} from "lucide-react";
import type { ProjectWithTasks } from "@/lib/types/catalog";
import { apiJson } from "@/lib/api-client";
import { ProjectFormDialog } from "@/components/projects/project-form-dialog";
import { TasksDrawer } from "@/components/projects/tasks-drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

interface ProjectsClientProps {
  slug: string;
  canEdit: boolean;
  initialProjects?: ProjectWithTasks[];
}

export function ProjectsClient({
  slug,
  canEdit,
  initialProjects,
}: ProjectsClientProps) {
  const [projects, setProjects] = React.useState<ProjectWithTasks[]>(
    initialProjects ?? []
  );
  const [isLoading, setIsLoading] = React.useState(initialProjects === undefined);
  const [isUpdating, setIsUpdating] = React.useState(false);
  const [filterTab, setFilterTab] = React.useState<"active" | "archived">("active");

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingProject, setEditingProject] = React.useState<ProjectWithTasks | null>(
    null
  );
  const [drawerProjectId, setDrawerProjectId] = React.useState<string | null>(null);
  const [confirmProject, setConfirmProject] =
    React.useState<ProjectWithTasks | null>(null);

  const loadProjects = React.useCallback(async () => {
    const data = await apiJson<{ projects: ProjectWithTasks[] }>(
      `/api/w/${slug}/projects`
    );
    setProjects(data.projects);
  }, [slug]);

  React.useEffect(() => {
    if (initialProjects !== undefined) return;
    let cancelled = false;
    apiJson<{ projects: ProjectWithTasks[] }>(`/api/w/${slug}/projects`)
      .then((data) => {
        if (!cancelled) setProjects(data.projects);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : "Failed to load projects.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, initialProjects]);

  const activeProjects = projects.filter((p) => p.archivedAt === null);
  const archivedProjects = projects.filter((p) => p.archivedAt !== null);
  const visibleProjects = filterTab === "active" ? activeProjects : archivedProjects;
  const drawerProject = projects.find((p) => p.id === drawerProjectId) ?? null;

  const handleToggleArchive = async (project: ProjectWithTasks) => {
    setIsUpdating(true);
    try {
      await apiJson(`/api/w/${slug}/projects/${project.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "toggleArchive",
          expectedVersion: project.version,
        }),
      });
      toast.success(
        project.archivedAt ? `"${project.name}" restored.` : `"${project.name}" archived.`
      );
      setConfirmProject(null);
      await loadProjects();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update project.");
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-5 p-4 sm:p-6 md:h-screen md:overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Projects &amp; Tasks
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {canEdit
              ? "Manage workspace projects, billable defaults, and nested tasks."
              : "View active projects and tasks available for time tracking."}
          </p>
        </div>

        {canEdit && (
          <Button
            size="sm"
            onClick={() => {
              setEditingProject(null);
              setModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 size-4" />
            New Project
          </Button>
        )}
      </div>

      {/* Filter Tabs */}
      <Tabs
        value={filterTab}
        onValueChange={(v) => setFilterTab(v as "active" | "archived")}
      >
        <TabsList>
          <TabsTrigger value="active">Active ({activeProjects.length})</TabsTrigger>
          <TabsTrigger value="archived">
            Archived ({archivedProjects.length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Projects Table (wraps tightly when short, scrolls when tall, full height when empty/loading) */}
      <div className="min-h-0 flex-1">
        <Card
          className={cn(
            "flex max-h-full flex-col overflow-hidden",
            (isLoading || visibleProjects.length === 0) && "h-full"
          )}
        >
          <CardContent className="flex min-h-0 flex-1 flex-col p-0">
            {isLoading ? (
              <div className="p-4 space-y-3 animate-pulse">
                <div className="h-9 w-full rounded-md bg-muted" />
                <div className="h-11 w-full rounded-md bg-muted/70" />
                <div className="h-11 w-full rounded-md bg-muted/70" />
                <div className="h-11 w-full rounded-md bg-muted/70" />
              </div>
            ) : visibleProjects.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-4 py-12 text-center">
                <FolderKanban className="mb-2 size-8 text-muted-foreground" />
                <p className="text-sm font-medium">
                  {filterTab === "active"
                    ? "No active projects yet"
                    : "No archived projects"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {filterTab === "active" && canEdit
                    ? "Click New Project above to create one."
                    : "Archived projects still keep historical time entries safe."}
                </p>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full caption-bottom text-sm">
                  <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                    <TableRow>
                      <TableHead>Project</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Billable Default</TableHead>
                      <TableHead>Tasks</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleProjects.map((project) => {
                      const activeTaskCount = project.tasks.filter(
                        (t) => t.archivedAt === null
                      ).length;
                      const isArchived = project.archivedAt !== null;
                      return (
                        <TableRow key={project.id}>
                          <TableCell className="font-medium">{project.name}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {project.code || "—"}
                          </TableCell>
                          <TableCell className="text-xs">
                            {project.clientName || "—"}
                          </TableCell>
                          <TableCell>
                            {project.billableDefault ? (
                              <Badge
                                variant="outline"
                                className="border-emerald-300 bg-emerald-50 text-emerald-700"
                              >
                                Billable
                              </Badge>
                            ) : (
                              <Badge variant="secondary">Non-billable</Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {activeTaskCount} active
                          </TableCell>
                          <TableCell>
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setDrawerProjectId(project.id)}
                              >
                                <ListTodo className="mr-1.5 size-3.5" />
                                {canEdit && !isArchived
                                  ? "Manage Tasks"
                                  : "View Tasks"}
                              </Button>

                              {canEdit && (
                                <>
                                  {!isArchived && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      title="Edit project"
                                      onClick={() => {
                                        setEditingProject(project);
                                        setModalOpen(true);
                                      }}
                                    >
                                      <Pencil className="size-3.5" />
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={isUpdating}
                                    title={
                                      isArchived
                                        ? "Restore project"
                                        : "Archive project"
                                    }
                                    onClick={() => setConfirmProject(project)}
                                  >
                                    {isArchived ? (
                                      <ArchiveRestore className="size-3.5" />
                                    ) : (
                                      <Archive className="size-3.5" />
                                    )}
                                  </Button>
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ProjectFormDialog
        key={`${modalOpen}-${editingProject?.id ?? "new"}`}
        slug={slug}
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingProject={editingProject}
        onSaved={loadProjects}
      />

      <TasksDrawer
        key={drawerProject?.id ?? "closed"}
        slug={slug}
        project={drawerProject}
        canEdit={canEdit && drawerProject?.archivedAt === null}
        onClose={() => setDrawerProjectId(null)}
        onChanged={loadProjects}
      />

      <ConfirmDialog
        open={confirmProject !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmProject(null);
        }}
        title={confirmProject?.archivedAt ? "Restore project?" : "Archive project?"}
        description={
          confirmProject?.archivedAt
            ? `Restore "${confirmProject.name}" back to active projects?`
            : `Archive "${confirmProject?.name ?? ""}"? Existing time entries stay intact, and it will no longer appear in active time entry lists.`
        }
        confirmLabel={confirmProject?.archivedAt ? "Restore" : "Archive"}
        confirmVariant={confirmProject?.archivedAt ? "default" : "destructive"}
        isPending={isUpdating}
        onConfirm={() =>
          confirmProject ? handleToggleArchive(confirmProject) : undefined
        }
      />
    </div>
  );
}
