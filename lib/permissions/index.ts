export type Role = "member" | "manager" | "admin";

export function hasRole(roles: readonly Role[], required: Role): boolean {
  return roles.includes(required);
}

export function canApproveTimesheets(roles: readonly Role[]): boolean {
  return roles.includes("manager") || roles.includes("admin");
}

export function canManageProjects(roles: readonly Role[]): boolean {
  return roles.includes("manager") || roles.includes("admin");
}

export function canManageMembers(roles: readonly Role[]): boolean {
  return roles.includes("admin");
}
