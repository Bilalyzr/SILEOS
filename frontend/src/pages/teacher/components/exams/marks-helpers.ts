/** Pure helpers for the marks grid: percent/grade preview, per-row validation and the header summary. */
import type { SheetEntry, SheetRow } from "./exams-types";

export interface RowDraft { marks: string; absent: boolean; remarks: string }
export type RowState = "absent" | "blank" | "invalid" | "ok";

export const REMARK_MAX = 500;

export function percentOf(marks: number, max: number): number {
  return max > 0 ? (marks / max) * 100 : 0;
}

export function gradeFor(pct: number, passPct: number): string {
  if (pct >= 90) return "O";
  if (pct >= 80) return "A+";
  if (pct >= 70) return "A";
  if (pct >= 60) return "B+";
  if (pct >= 50) return "B";
  return pct >= passPct ? "C" : "F";
}

export function validateMarks(raw: string, max: number): { valid: boolean; blank: boolean; value: number | null; error: string } {
  const text = raw.trim();
  if (!text) return { valid: false, blank: true, value: null, error: "" };
  const value = Number(text);
  if (Number.isNaN(value)) return { valid: false, blank: false, value: null, error: "Enter a number" };
  if (value < 0) return { valid: false, blank: false, value: null, error: "Marks cannot be negative" };
  if (value > max) return { valid: false, blank: false, value: null, error: `Cannot exceed ${max}` };
  return { valid: true, blank: false, value, error: "" };
}

export function rowState(d: RowDraft, max: number): RowState {
  if (d.absent) return "absent";
  const check = validateMarks(d.marks, max);
  return check.blank ? "blank" : check.valid ? "ok" : "invalid";
}

export const draftFromRow = (r: SheetRow): RowDraft => ({ marks: r.marks === null ? "" : String(r.marks), absent: r.absent, remarks: r.remarks ?? "" });

export function draftsFromRows(rows: readonly SheetRow[]): Record<number, RowDraft> {
  return Object.fromEntries(rows.map((r) => [r.member_id, draftFromRow(r)]));
}

export const sameDraft = (a: RowDraft, b: RowDraft) => a.absent === b.absent && a.remarks === b.remarks && a.marks.trim() === b.marks.trim();

export function isDirty(rows: readonly SheetRow[], drafts: Record<number, RowDraft>): boolean {
  return rows.some((r) => drafts[r.member_id] && !sameDraft(drafts[r.member_id], draftFromRow(r)));
}

export function summarize(rows: readonly SheetRow[], drafts: Record<number, RowDraft>, max: number) {
  let marked = 0, absent = 0, blank = 0, invalid = 0, sum = 0;
  for (const r of rows) {
    const d = drafts[r.member_id];
    const state = d ? rowState(d, max) : "blank";
    if (state === "absent") absent += 1;
    else if (state === "ok") { marked += 1; sum += Number(d.marks); }
    else if (state === "invalid") invalid += 1;
    else blank += 1;
  }
  return { total: rows.length, marked, absent, blank, invalid, average: marked ? sum / marked : null };
}

export function buildEntries(rows: readonly SheetRow[], drafts: Record<number, RowDraft>, max: number): SheetEntry[] {
  return rows.map((r) => {
    const d = drafts[r.member_id] ?? draftFromRow(r);
    const marks = d.absent ? null : validateMarks(d.marks, max).value;
    return { member_id: r.member_id, marks, absent: d.absent, remarks: d.remarks.trim() };
  });
}
