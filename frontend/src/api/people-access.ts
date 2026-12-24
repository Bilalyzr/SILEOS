/** People & Access client (Phase SA2). The Superadmin sees every campus, a campus admin their own; sign-out-everyone is Superadmin only. */
import { api } from "./axios";
import type { CampusRoleKey } from "@/config/roles";
import type {
  AccessAccount, AccessInstitution, AccessInvitation, ProvisionInput, ProvisionResult, RevokedByRole,
} from "@/types/people-access";
import type { SystemAuditLog } from "@/types/governance";

const PA = "/administration/people-access";
const get = <T>(path: string) => api.get<T>(path).then((r) => r.data);
const post = <T>(path: string, body: object = {}) => api.post<T>(path, body).then((r) => r.data);

export const peopleAccessApi = {
  myPermissions: () => get<{ role: CampusRoleKey | null; revoked: string[]; disabledModules?: string[]; subscriptionStatus?: string }>("/access/my-permissions"),
  institutions: () => get<AccessInstitution[]>(`${PA}/institutions`),
  accounts: () => get<AccessAccount[]>(`${PA}/accounts`),
  provision: (body: ProvisionInput) => post<ProvisionResult>(`${PA}/accounts`, body),
  changeRole: (userId: number, role: CampusRoleKey, institutionId?: number) =>
    post<AccessAccount>(`${PA}/accounts/${userId}/role`, { role, institutionId }),
  setStatus: (userId: number, status: "active" | "suspended") => post<AccessAccount>(`${PA}/accounts/${userId}/status`, { status }),
  forceLogout: (userId: number) => post<{ revokedUserId: number }>(`${PA}/accounts/${userId}/logout`),
  forceLogoutAll: () => post<{ accounts: number }>("/superadmin/sessions/revoke-all"),
  permissions: () => get<RevokedByRole>(`${PA}/permissions`),
  savePermissions: (role: CampusRoleKey, revoked: string[]) =>
    api.put<{ role: CampusRoleKey; revoked: string[] }>(`${PA}/permissions/${role}`, { revoked }).then((r) => r.data),
  resetPermissions: (role: CampusRoleKey) =>
    api.delete<{ role: CampusRoleKey; revoked: string[] }>(`${PA}/permissions/${role}`).then((r) => r.data),
  invitations: () => get<AccessInvitation[]>(`${PA}/invitations`),
  resendInvitation: (id: number) => post<{ id: number; expiresAt: string }>(`${PA}/invitations/${id}/resend`),
  revokeInvitation: (id: number) => api.delete(`${PA}/invitations/${id}`).then((r) => r.data),
  audit: () => get<SystemAuditLog[]>(`${PA}/audit`),
};
