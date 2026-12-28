import type { GatePass } from "@/types/parent";

const KINDS: Record<string, string> = { day_outing: "Day Outing", home_leave: "Home Leave", medical: "Medical", vacation: "Vacation", outpass: "Outpass", leave: "Leave" };
export const passKind = (kind: string) => KINDS[kind] ?? kind.replace(/_/g, " ");

export const awaitingConsent = (p: GatePass, now = Date.now()) =>
  !p.guardian_decision && (p.status === "pending" || p.status === "approved") && new Date(p.returns_at).getTime() > now;
