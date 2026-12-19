/** Teacher Progress — formatting, legal status moves and intervention-form validation. */
import type { InterventionStatus } from "./progress-types";

export const fmtPct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${Math.round(v * 10) / 10}%`);

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Mirrors the server flow: open ↔ in_progress, in_progress → resolved, resolved → open. */
const NEXT: Record<InterventionStatus, InterventionStatus[]> = { open: ["in_progress"], in_progress: ["open", "resolved"], resolved: ["open"] };
export const legalNext = (s: InterventionStatus): InterventionStatus[] => NEXT[s];

export const todayIso = () => new Date().toISOString().slice(0, 10);

export interface InterventionForm { reason: string; notes: string; plan: string; followUp: string }

export function validateIntervention(f: InterventionForm, today = todayIso()): Record<"reason" | "plan" | "notes" | "followUp", string> {
  const reason = f.reason.trim().length;
  const plan = f.plan.trim().length;
  return {
    reason: reason < 3 ? "Reason needs at least 3 characters" : reason > 200 ? "Reason can be at most 200 characters" : "",
    plan: plan < 3 ? "Action plan needs at least 3 characters" : plan > 4000 ? "Action plan can be at most 4000 characters" : "",
    notes: f.notes.length > 4000 ? "Notes can be at most 4000 characters" : "",
    followUp: f.followUp && f.followUp < today ? "Follow-up date cannot be in the past" : "",
  };
}
