export interface TaskDTO {
  id: string;
  workspaceId: string;
  projectId: string;
  name: string;
  externalRef: string | null;
  archivedAt: Date | string | null;
  version: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ProjectDTO {
  id: string;
  workspaceId: string;
  name: string;
  code: string | null;
  clientName: string | null;
  color: string;
  billableDefault: boolean;
  taskRequired: boolean;
  archivedAt: Date | string | null;
  version: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export type ProjectWithTasks = ProjectDTO & {
  tasks: TaskDTO[];
};
