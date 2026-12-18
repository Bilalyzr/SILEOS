import type { CanvasKpi } from "@/components/analytics/DashboardCanvas";
import type { AssignmentRow, AttendanceRow, FeeAccounts, ProgressSnapshot, TodayAction, TodayMetric } from "./dashboard-types";

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Exactly four KPI cards from the API metrics; a missing slot reads 0, never blank. */
export function kpisFrom(metrics: TodayMetric[] | undefined): CanvasKpi[] {
  const list = (metrics ?? []).slice(0, 4);
  return list.map((m) => ({
    label: m.label,
    value: m.value && m.value.trim() ? m.value : "0",
    delta: m.detail || undefined,
    deltaTone: m.tone === "green" ? "good" : m.tone === "red" || m.tone === "rose" ? "bad" : "neutral",
  }));
}

export const attendanceBars = (rows: AttendanceRow[] | undefined) =>
  (rows ?? []).map((r) => ({
    label: r.course_name.length > 18 ? `${r.course_name.slice(0, 17)}…` : r.course_name,
    percentage: Math.round(num(r.percentage) * 10) / 10,
  }));

/** One point per term, SGPA when the college grades that way, else the term percentage. */
export function termTrend(snapshot: ProgressSnapshot | null | undefined) {
  return (snapshot?.term_history ?? []).map((t) => ({
    label: t.termLabel,
    value: num(t.sgpa) > 0 ? num(t.sgpa) : num(t.percentage),
  }));
}

/** The backend links into the old campus page; map each view onto the student portal. */
export function studentHref(href: string | undefined, fallback: string): string {
  if (!href) return fallback;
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

export const timeOf = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

export const actionLabel = (a: TodayAction) => a.cta_label || "Open";

const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export interface BlueprintSources {
  metrics?: TodayMetric[]; attendance?: AttendanceRow[]; progress?: ProgressSnapshot | null;
  assignments?: AssignmentRow[]; fees?: FeeAccounts | null;
}

/** The four blueprint KPIs: attendance %, GPA/average, pending assignments, fee clearance. */
export function blueprintKpis(src: BlueprintSources): CanvasKpi[] {
  const att = (src.metrics ?? []).find((m) => m.key === "attendance" || /attendance/i.test(m.label));
  const rows = src.attendance ?? [];
  const avg = rows.length ? rows.reduce((t, r) => t + num(r.percentage), 0) / rows.length : null;
  const attendance: CanvasKpi = att && att.value?.trim()
    ? { label: "Overall attendance", value: att.value, delta: att.detail || undefined, deltaTone: att.tone === "red" || att.tone === "rose" ? "bad" : att.tone === "green" ? "good" : "neutral" }
    : { label: "Overall attendance", value: avg === null ? "0%" : `${avg.toFixed(1)}%`, delta: avg === null ? "No sessions recorded yet" : avg < 75 ? "Below the 75% minimum" : "Above the 75% minimum", deltaTone: avg !== null && avg < 75 ? "bad" : "neutral" };

  const last = (src.progress?.term_history ?? []).slice(-1)[0];
  const score = last ? (num(last.sgpa) > 0 ? `${num(last.sgpa).toFixed(2)} SGPA` : `${Math.round(num(last.percentage))}%`) : "—";
  const gpa: CanvasKpi = { label: "Current GPA / average", value: score, delta: last ? last.termLabel : "No results published yet", deltaTone: "neutral" };

  const pending = (src.assignments ?? []).filter((a) => !a.submission || a.submission.status === "ASSIGNED");
  const next = [...pending].sort((a, b) => a.due_at.localeCompare(b.due_at))[0];
  const assignments: CanvasKpi = {
    label: "Pending assignments", value: String(pending.length),
    delta: next ? `Next: ${next.title}` : "Nothing pending", deltaTone: pending.length ? "bad" : "good",
  };

  const due = (src.fees?.assignments ?? []).reduce((t, a) => t + Math.max(0, num(a.balance)), 0);
  const fees: CanvasKpi = { label: "Fee clearance", value: due > 0 ? `${money(due)} due` : "Cleared", delta: due > 0 ? "Pay at the finance desk or online" : "No balance outstanding", deltaTone: due > 0 ? "bad" : "good" };
  return [attendance, gpa, assignments, fees];
}
