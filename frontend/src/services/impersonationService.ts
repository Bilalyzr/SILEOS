/**
 * campusImpersonationService — Answers doc 2026-12-11: Campus OS adopts the
 * sashalms impersonation flow exactly (30-min token, sessionStorage stash,
 * exit restores, anti-chaining). Superadmin → any campus account; Camp-Admin →
 * accounts inside their own campus only. No reason required. Sessions are
 * audited ONLY in the platform-level log (camp_superadmin visibility).
 */
import { api } from "../api/axios";

export interface ImpersonationStart {
  access_token: string;
  token_type: string;
  expires_in: number;
  target: { id: number; display_name: string; role: string; email: string };
  log_id: number;
}

export interface ImpersonationAuditRow {
  id: number;
  actor_role: string;
  admin_email: string;
  admin_name: string;
  target_email: string;
  target_name: string;
  target_role: string;
  target_campus: string;
  started_at: string;
  ended_at?: string | null;
  duration_min?: number | null;
  status: "open" | "stale" | "closed";
  reason?: string | null;
}

export const campusImpersonationService = {
  /** Mint a 30-min session token for a campus account (superadmin/admin). */
  start: (targetUserId: number, reason?: string) =>
    api
      .post<ImpersonationStart>(`/institutions/platform/impersonate/${targetUserId}`, reason ? { reason } : undefined)
      .then((r) => r.data),

  /** Idempotent audit-row close (shared with the LMS machinery). */
  end: () => api.post("/admin/impersonate/end").then((r) => r.data),

  /** Platform-level audit feed — camp_superadmin only; stale sessions are
   *  lazily closed server-side on read. */
  auditLogs: (status: "all" | "open" | "stale" | "closed" = "all") =>
    api
      .get<ImpersonationAuditRow[]>("/institutions/platform/impersonation-logs", {
        params: { status },
      })
      .then((r) => r.data),
};
