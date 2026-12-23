/** People & Access (Phase SA2). Mirrors backend services/people_access.py. */
import type { CampusRoleKey } from "@/config/roles";

export interface AccessMembership {
  institutionId: number; institution: string; memberId: number; memberRole: string; department: string; status: string;
}
export interface AccessAccount {
  userId: number; name: string; email: string; role: CampusRoleKey; accountRole: string;
  status: "active" | "suspended"; lastLoginAt: string | null; memberships: AccessMembership[];
}
export interface AccessInstitution { id: number; name: string }
export interface AccessInvitation {
  id: number; institutionId: number; institution: string; email: string; role: string; department: string; expiresAt: string; expired: boolean;
}
export interface ProvisionInput {
  fullName: string; email: string; role: "admin" | "manager" | "teacher" | "student" | "finance" | "warden";
  institutionId: number; department: string; mode: "ACCOUNT" | "INVITE";
}
export interface ProvisionResult { mode: "ACCOUNT" | "INVITE"; email: string; temporaryPassword: string | null }
export type RevokedByRole = Record<CampusRoleKey, string[]>;
