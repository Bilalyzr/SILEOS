/** Shared labels and helpers for the People & Access tabs. */
import { CAMPUS_ROLE_LABELS, CAMPUS_ROLES, type CampusRoleKey } from "@/config/roles";

// Parents are linked to students rather than assigned a staff role, so they are not offered here.
export const ROLE_OPTIONS = CAMPUS_ROLES.filter((r) => r !== "parent").map((value) => ({ value, label: CAMPUS_ROLE_LABELS[value] }));
/** Takes any string: stored records may name a role that no longer exists. */
export const roleLabel = (role: string) => CAMPUS_ROLE_LABELS[role as CampusRoleKey] ?? role;

/** The server's own sentence when it sent one (e.g. the last-Superadmin guard). */
export function errorText(error: unknown, fallback: string): string {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && typeof detail[0]?.msg === "string") return detail[0].msg;
  return fallback;
}

export const when = (iso: string | null | undefined, empty = "Never") => (iso ? new Date(iso).toLocaleString() : empty);

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";

export const ACCOUNTS_KEY = ["people-access", "accounts"] as const;
export const AUDIT_KEY = ["people-access", "audit"] as const;
export const INVITES_KEY = ["people-access", "invitations"] as const;
export const PERMISSIONS_KEY = ["people-access", "permissions"] as const;
export const SESSIONS_KEY = ["people-access", "sessions"] as const;
