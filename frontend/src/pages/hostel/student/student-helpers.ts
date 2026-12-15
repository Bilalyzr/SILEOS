/** Pure helpers for the resident's own hostel screens. */
import type { FeeStatus, HostelPass } from "@/api/campus-hostel";

export type StudentTab = "room" | "passes" | "attendance" | "mess" | "complaints";
export const STUDENT_TABS: { id: StudentTab; label: string }[] = [
  { id: "room", label: "My room" },
  { id: "passes", label: "Gate passes" },
  { id: "attendance", label: "Attendance" },
  { id: "mess", label: "Mess" },
  { id: "complaints", label: "Complaints" },
];

export const FEE_LABEL: Record<FeeStatus, string> = { paid: "Hostel fee paid", due: "Hostel fee due", overdue: "Hostel fee overdue", none: "No hostel fee set" };

export type StepState = "done" | "current" | "todo" | "stopped";
export interface Step { label: string; state: StepState }

/** The live approval tracker: Requested, Approved, Out, Back. A rejected pass stops at step one. */
export function passSteps(pass: HostelPass): Step[] {
  if (pass.status === "rejected") return [{ label: "Requested", state: "done" }, { label: "Rejected", state: "stopped" }];
  const rank = { pending: 0, approved: 1, checked_out: 2, overdue: 2, checked_in: 3, returned: 3, rejected: 0 }[pass.status];
  return ["Requested", "Approved", "Out", "Back"].map((label, i) => ({ label, state: i < rank ? "done" : i === rank ? (rank === 3 ? "done" : "current") : "todo" }));
}

/** Only an approved (or later) pass has a slip to show at the gate. */
export const hasSlip = (pass: HostelPass): boolean => ["approved", "checked_out", "overdue", "checked_in", "returned"].includes(pass.status);

/** `datetime-local` value (local time, no zone) to an ISO instant. */
export const toIso = (local: string): string => new Date(local).toISOString();

/** Today as YYYY-MM-DD in the browser's zone. */
export const todayLocal = (offsetDays = 0): string => {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Monday-based index of today (0 = Monday), to highlight today's menu. */
export const todayIndex = (now: Date = new Date()): number => (now.getDay() + 6) % 7;
