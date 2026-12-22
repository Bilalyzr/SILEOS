/**
 * accessService — typed adapters for the Campus OS People & Access workspace
 * (STEP 3). Existing endpoints are wrapped as-is; net-new permission-matrix
 * persistence is marked `TODO(api)` and returns typed empty data.
 */
import { api } from "../api/axios";

const ROOT = "/institutions";

export interface AccessMember {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
  department?: string;
  member_id?: number;
  user_id?: number;
}

export interface AccessAuditEntry {
  id: number;
  actor: string;
  action: string;
  detail: string;
  at: string;
}

export interface PendingInvite {
  id: number;
  email: string;
  role: string;
  department?: string;
  expires_at?: string;
  status?: string;
}

export const accessService = {
  /** Directory of campus accounts (from the institution overview). */
  async directory(institutionId: number): Promise<AccessMember[]> {
    const overview = await api
      .get<Record<string, unknown>>(`${ROOT}/${institutionId}`)
      .then((r) => r.data);
    const members = (overview?.members ?? []) as AccessMember[];
    return members.map((m) => ({
      ...m,
      member_id: Number(m.id ?? m.member_id),
      status: String(m.status ?? "active"),
    }));
  },

  /** Suspend or restore a member's access (operations roles; audited). */
  setMemberStatus: async (
    institutionId: number,
    memberId: number,
    status: "active" | "suspended",
    role: string,
    department: string,
  ) =>
    api
      .patch(`${ROOT}/${institutionId}/members/${memberId}`, { role, status, department })
      .then((r) => r.data),

  /** Change a member's institution role (operations roles; audited). */
  changeMemberRole: async (
    institutionId: number,
    memberId: number,
    body: { role: string; department?: string; status?: string },
  ) => api.patch(`${ROOT}/${institutionId}/members/${memberId}`, body).then((r) => r.data),

  /** Access audit trail — recent role/access mutations (operations roles). */
  auditTrail: async (institutionId: number): Promise<AccessAuditEntry[]> =>
    api
      .get<AccessAuditEntry[]>(`${ROOT}/${institutionId}/audit`)
      .then((r) => r.data),

  /** Pending invitations across campuses the actor manages (sashalms-style
   *  invite controls); filter to one campus client-side. */
  pendingInvites: async (): Promise<
    { id: number; institution_id?: number; email: string; role: string; expires_at: string }[]
  > =>
    api.get(`${ROOT}/invitations`).then((r) => r.data),

  /** Revoke a pending invitation. */
  revokeInvite: (institutionId: number, inviteId: number) =>
    api.delete(`${ROOT}/${institutionId}/invitations/${inviteId}`),

  // TODO(api): per-user module-permission overrides (sashalms-style custom
  // matrix per account) — Campus OS keeps roles canonical for now, so this
  // adapter is intentionally absent; the role switch covers access changes.
};
