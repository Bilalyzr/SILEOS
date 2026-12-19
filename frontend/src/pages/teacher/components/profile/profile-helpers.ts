/** Teacher Profile — validation and formatting helpers. */
import type { LeaveRequest, LeaveStatus } from "./profile-types";

export const PHONE_RE = /^[0-9+()\- ]{6,30}$/;
export const validatePhone = (v: string): string => (!v.trim() || PHONE_RE.test(v.trim()) ? "" : "Use 6–30 digits, spaces, + ( ) or -.");

export interface PasswordForm { current: string; next: string; confirm: string }
/** Mirrors the server rules: 8+ chars with upper, lower and a digit; confirmation must match. */
export function validatePassword(f: PasswordForm): Partial<Record<keyof PasswordForm, string>> {
  const out: Partial<Record<keyof PasswordForm, string>> = {};
  if (!f.current) out.current = "Enter your current password";
  if (f.next.length < 8) out.next = "At least 8 characters";
  else if (!/[A-Z]/.test(f.next) || !/[a-z]/.test(f.next) || !/\d/.test(f.next)) out.next = "Include an uppercase letter, a lowercase letter and a number";
  if (f.confirm !== f.next) out.confirm = "Passwords do not match";
  return out;
}

export const LEAVE_LABELS: Record<LeaveStatus, string> = { pending: "Pending", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled" };
export const canCancelLeave = (l: LeaveRequest, today: string): boolean => (l.status === "pending" || l.status === "approved") && l.ends_on >= today;
export const fmtDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
export const fmtSlot = (s: { starts_at: string; ends_at: string }) => {
  const a = new Date(s.starts_at), b = new Date(s.ends_at);
  const t = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${a.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${t(a)}–${t(b)}`;
};
export const todayIso = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
