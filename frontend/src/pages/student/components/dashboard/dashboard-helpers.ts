import type { CanvasKpi } from "@/components/analytics/DashboardCanvas";
import type { AssignmentRow, AttendanceRow, FeeAccounts, ProgressSnapshot, TodayAction, TodayMetric } from "./dashboard-types";

const num = (v: unknown): number => { const n = typeof v === "string" && v.trim() ? Number(v) : v; return typeof n === "number" && Number.isFinite(n) ? n : 0; };
const text = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : fallback);
/** The API stores some of these as free-form JSON: anything that is not an array of objects counts as empty. */
const objects = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as T[]) : []);

/** Exactly four KPI cards from the API metrics; a missing slot reads 0, never blank. */
export function kpisFrom(metrics: TodayMetric[] | undefined): CanvasKpi[] {
  const list = objects<TodayMetric>(metrics).slice(0, 4);
  return list.map((m) => ({
    label: text(m.label),
    value: text(m.value).trim() || "0",
    delta: text(m.detail) || undefined,
    deltaTone: m.tone === "green" ? "good" : m.tone === "red" || m.tone === "rose" ? "bad" : "neutral",
  }));
}

export const attendanceBars = (rows: AttendanceRow[] | undefined) =>
  objects<AttendanceRow>(rows).map((r) => {
    const name = text(r.course_name, "Course");
    return { label: name.length > 18 ? `${name.slice(0, 17)}…` : name, percentage: Math.round(num(r.percentage) * 10) / 10 };
  });

/** One point per term, SGPA when the college grades that way, else the term percentage. */
export function termTrend(snapshot: ProgressSnapshot | null | undefined) {
  return objects<TermRow>(snapshot?.term_history).map((t) => ({
    label: text(t.termLabel, "Term"),
    value: num(t.sgpa) > 0 ? num(t.sgpa) : num(t.percentage),
  }));
}

/** The backend links into the old campus page; map each view onto the student portal. */
export function studentHref(href: string | undefined, fallback: string): string {
  if (typeof href !== "string" || !href) return fallback;
  if (href.startsWith("/student/")) return href;
  const view = /[?&]view=([a-z-]+)/.exec(href)?.[1];
  const map: Record<string, string> = {
    goals: "/student/progress", timetable: "/student/academics", announcements: "/student/requests",
    attendance: "/student/academics", exams: "/student/exams", fees: "/student/fees",
  };
  return (view && map[view]) || fallback;
}

export const PRIORITY_CLASS: Record<string, string> = {
  high: "bg-rose-100 text-rose-800",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-slate-100 text-slate-700",
};

export const timeOf = (iso: unknown): string => {
  const d = new Date(typeof iso === "string" || typeof iso === "number" ? iso : NaN);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

export const actionLabel = (a: TodayAction) => a.cta_label || "Open";

type TermRow = NonNullable<ProgressSnapshot["term_history"]>[number];
export const list = objects;
const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export interface BlueprintSources {
  metrics?: TodayMetric[]; attendance?: AttendanceRow[]; progress?: ProgressSnapshot | null;
  assignments?: AssignmentRow[]; fees?: FeeAccounts | null;
}

/** The four blueprint KPIs: attendance %, GPA/average, pending assignments, fee clearance. */
export function blueprintKpis(src: BlueprintSources): CanvasKpi[] {
  const att = objects<TodayMetric>(src.metrics).find((m) => m.key === "attendance" || /attendance/i.test(text(m.label)));
  const rows = objects<AttendanceRow>(src.attendance);
  const avg = rows.length ? rows.reduce((t, r) => t + num(r.percentage), 0) / rows.length : null;
  const attendance: CanvasKpi = att && text(att.value).trim()
    ? { label: "Overall attendance", value: text(att.value), delta: text(att.detail) || undefined, deltaTone: att.tone === "red" || att.tone === "rose" ? "bad" : att.tone === "green" ? "good" : "neutral" }
    : { label: "Overall attendance", value: avg === null ? "0%" : `${avg.toFixed(1)}%`, delta: avg === null ? "No sessions recorded yet" : avg < 75 ? "Below the 75% minimum" : "Above the 75% minimum", deltaTone: avg !== null && avg < 75 ? "bad" : "neutral" };

  const last = objects<TermRow>(src.progress?.term_history).slice(-1)[0];
  const score = last ? (num(last.sgpa) > 0 ? `${num(last.sgpa).toFixed(2)} SGPA` : `${Math.round(num(last.percentage))}%`) : "—";
  const gpa: CanvasKpi = { label: "Current GPA / average", value: score, delta: last ? text(last.termLabel, "Latest term") : "No results published yet", deltaTone: "neutral" };

  const pending = objects<AssignmentRow>(src.assignments).filter((a) => !a.submission || a.submission.status === "ASSIGNED");
  const next = [...pending].sort((a, b) => text(a.due_at).localeCompare(text(b.due_at)))[0];
  const assignments: CanvasKpi = {
    label: "Pending assignments", value: String(pending.length),
    delta: next ? `Next: ${text(next.title, "Assignment")}` : "Nothing pending", deltaTone: pending.length ? "bad" : "good",
  };

  const due = objects<{ balance?: number }>(src.fees?.assignments).reduce((t, a) => t + Math.max(0, num(a.balance)), 0);
  const fees: CanvasKpi = { label: "Fee clearance", value: due > 0 ? `${money(due)} due` : "Cleared", delta: due > 0 ? "Pay at the finance desk or online" : "No balance outstanding", deltaTone: due > 0 ? "bad" : "good" };
  return [attendance, gpa, assignments, fees];
}
