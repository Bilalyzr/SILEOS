/** Pure helpers for the roll-call board: labels, drafts and counts. No React, no network. */
import type { RollCallEntry, RollSession, RollStatus } from "@/api/campus-hostel";

export const SESSION_LABEL: Record<RollSession, string> = { morning: "Morning", evening: "Evening", night_curfew: "Night curfew" };

export const STATUS_LABEL: Record<RollStatus, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  on_leave: "On approved leave",
  sick_bay: "Sick bay",
};

/** The four marks a warden can give. "On approved leave" is set by the gate, never by hand. */
export const MARKABLE: readonly RollStatus[] = ["present", "absent", "late", "sick_bay"];

export interface Mark {
  status: RollStatus;
  remarks: string;
}
export type Draft = Record<number, Mark>;

/** Today in the browser's calendar, as YYYY-MM-DD (the date input and the API both use this form). */
export const todayLocal = (now: Date = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

export const daysAgo = (days: number, now: Date = new Date()): string => todayLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));

/** What a row shows: the warden's unsaved mark first, then the saved one. */
export function effective(entry: RollCallEntry, draft: Draft): Mark | null {
  return draft[entry.member_id] ?? (entry.status ? { status: entry.status, remarks: entry.remarks } : null);
}

/** A resident the gate says is out: not markable, whatever the draft holds. */
export const isAway = (entry: RollCallEntry): boolean => entry.status === "on_leave" && entry.auto;

export function countStatuses(entries: readonly RollCallEntry[], draft: Draft): Record<RollStatus | "unmarked" | "total", number> {
  const out = { present: 0, absent: 0, late: 0, on_leave: 0, sick_bay: 0, unmarked: 0, total: entries.length };
  for (const entry of entries) out[effective(entry, draft)?.status ?? "unmarked"] += 1;
  return out;
}

/** Marks that differ from what the server holds: only these are sent. */
export function changes(entries: readonly RollCallEntry[], draft: Draft): { member_id: number; status: RollStatus; remarks: string }[] {
  const out: { member_id: number; status: RollStatus; remarks: string }[] = [];
  for (const entry of entries) {
    const mark = draft[entry.member_id];
    if (!mark || isAway(entry)) continue;
    if (mark.status !== entry.status || mark.remarks.trim() !== entry.remarks) out.push({ member_id: entry.member_id, status: mark.status, remarks: mark.remarks.trim() });
  }
  return out;
}

/** "Mark all remaining present": only unmarked residents, never people who are away or already marked. */
export function markRemainingPresent(entries: readonly RollCallEntry[], draft: Draft): Draft {
  const next: Draft = { ...draft };
  for (const entry of entries) if (!isAway(entry) && !effective(entry, draft)) next[entry.member_id] = { status: "present", remarks: "" };
  return next;
}

export const floors = (entries: readonly RollCallEntry[]): string[] =>
  [...new Set(entries.map((e) => e.floor))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
