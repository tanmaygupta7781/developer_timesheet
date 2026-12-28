import type { Role } from "@/lib/permissions";

export interface MemberRow {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  roles: Role[];
  status: "active" | "deactivated";
  approverMembershipId: string | null;
  approverName: string | null;
  version: number;
}
