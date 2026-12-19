/** Safe formatters and KPI derivation: zero renders as 0 / 0%, never blank or NaN. */
import type { CanvasKpi } from "@/components/analytics/DashboardCanvas";
import type { Period, TeacherDashboardData } from "./dashboard-types";

export const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);
export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export const PERIOD_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7D" },
  { value: "term", label: "This Term" },
] as const satisfies readonly { value: Period; label: string }[];

const PERIOD_NOTE: Record<Period, string> = { today: "today", "7d": "last 7 days", term: "this term" };

export function teacherKpis(d: TeacherDashboardData | undefined): CanvasKpi[] {
  const k = d?.kpis;
  const records = num(k?.attendance_records);
  return [
    { label: "Classes Today", value: plural(num(k?.classes_today), "Session"), detail: `${num(k?.classes_marked)} marked, ${num(k?.classes_pending)} pending` },
    { label: "Avg Class Attendance", value: `${num(k?.avg_attendance)}%`, detail: records ? `Across assigned courses, ${PERIOD_NOTE[d?.period ?? "today"]}` : `No attendance recorded ${PERIOD_NOTE[d?.period ?? "today"]}` },
    { label: "Pending Grading", value: plural(num(k?.pending_grading), "Submission"), detail: "Across assignments & exams" },
    { label: "At-Risk Mentees", value: plural(num(k?.at_risk), "Student"), detail: "<75% att. or low score" },
  ];
}

export const greetingLine = (d: TeacherDashboardData | undefined) => `${d?.greeting ?? "Welcome"}${d?.first_name ? `, ${d.first_name}` : ""}`;
export const subtitleLine = (d: TeacherDashboardData | undefined) => [d?.department, d?.term].filter(Boolean).join(" • ") || "Your teaching day";

export const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
