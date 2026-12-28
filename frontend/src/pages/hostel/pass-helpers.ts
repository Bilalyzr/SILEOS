/** Pure helpers for the gate-pass screens: tabs, labels, what can happen next. */
import type { HostelPass, PassKind, PassStatus } from "@/api/campus-hostel";

export type PassTab = "pending" | "ready" | "out" | "overdue" | "all";

export const PASS_TABS: { id: PassTab; label: string }[] = [
  { id: "pending", label: "Pending approvals" },
  { id: "ready", label: "Ready to leave" },
  { id: "out", label: "Currently out" },
  { id: "overdue", label: "Overdue alerts" },
  { id: "all", label: "All history" },
];

export const KIND_LABEL: Record<PassKind, string> = {
  day_outing: "Day outing",
  home_leave: "Home leave",
  medical: "Medical",
  vacation: "Vacation",
  outpass: "Outpass",
  leave: "Leave",
};

/** The four types a warden picks from; outpass and leave are older requests and still display. */
export const ISSUE_KINDS: PassKind[] = ["day_outing", "home_leave", "medical", "vacation"];

export const NEEDS_GUARDIAN: readonly PassKind[] = ["home_leave", "vacation"];

export function inTab(pass: HostelPass, tab: PassTab): boolean {
  switch (tab) {
    case "pending": return pass.status === "pending";
    case "ready": return pass.status === "approved";
    case "out": return pass.status === "checked_out" || pass.status === "overdue";
    case "overdue": return pass.status === "overdue";
    default: return true;
  }
}

export const tabCount = (passes: readonly HostelPass[], tab: PassTab): number => passes.filter((p) => inTab(p, tab)).length;

export const isOut = (status: PassStatus): boolean => status === "checked_out" || status === "overdue";

/** Home leave and vacation cannot leave until the guardian has been contacted. */
export const gateBlockedReason = (pass: HostelPass): string | null =>
  pass.guardian_decision === "DECLINED"
    ? `The guardian declined this pass: ${pass.guardian_decision_reason}`
    : NEEDS_GUARDIAN.includes(pass.kind) && !pass.guardian_verified ? "Verify the guardian before this student leaves." : null;

/** datetime-local inputs hold local wall time; the API wants an instant with an offset. */
export const toInstant = (local: string): string => new Date(local).toISOString();

export const localInput = (date: Date): string => {
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
