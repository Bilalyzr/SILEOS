/** Band 1: attendance, performance, fees and what needs the guardian. */
import { Link } from "react-router-dom";
import type { CanvasKpi } from "@/components/analytics/DashboardCanvas";
import type { ParentDashboardData } from "@/types/parent";
import { count, percent, rupees } from "./dashboard-format";

const MARKS: Record<string, [string, string]> = {
  present: ["Present Today", "bg-emerald-50 text-emerald-700"],
  absent: ["Absent Today", "bg-rose-50 text-rose-700"],
  late: ["Late Today", "bg-amber-50 text-amber-700"],
  od: ["On Duty Today", "bg-emerald-50 text-emerald-700"],
  excused: ["Excused Today", "bg-slate-100 text-slate-600"],
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function dashboardKpis({ kpis }: ParentDashboardData): CanvasKpi[] {
  const [mark, tone] = MARKS[kpis.today_status ?? ""] ?? ["Not marked today", "bg-slate-100 text-slate-600"];
  const score = kpis.latest_score;
  const delta = kpis.score_delta;
  const balance = count(kpis.pending_fee_balance);
  const overdue = count(kpis.fee_overdue);
  const needed = count(kpis.action_needed);
  const acts = kpis.actions;
  return [
    {
      label: "Child Attendance",
      value: <>{percent(kpis.attendance_percent)} <span className={`rounded-full px-2 py-0.5 align-middle text-xs font-medium ${tone}`}>{mark}</span></>,
      detail: kpis.attendance_recorded ? "From the class register" : "No attendance recorded for this period",
    },
    {
      label: "Academic Performance",
      value: score.kind === "CGPA" ? `${count(score.value).toFixed(2)} CGPA` : percent(score.value),
      detail: score.kind === "NONE" ? "No results published yet" : delta == null ? "First published term" : undefined,
      delta: delta == null || score.kind === "NONE" ? undefined : `${delta >= 0 ? "+" : ""}${delta} on the previous term`,
      deltaDirection: (delta ?? 0) < 0 ? "down" : "up",
      deltaTone: (delta ?? 0) < 0 ? "bad" : "good",
    },
    {
      label: "Fee Balance",
      value: (
        <Link to="/parent/fees" className={balance <= 0 ? "text-emerald-700" : overdue > 0 ? "text-rose-700" : "text-amber-700"}>
          {balance <= 0 ? "Cleared" : `${rupees(balance)} Due`}
        </Link>
      ),
      detail: kpis.finance_enabled === false ? "Fees are not managed here" : overdue > 0 ? `${rupees(overdue)} overdue` : "Nothing overdue",
    },
    {
      label: "Safety & Action Alerts",
      value: <span className={needed > 0 ? "text-amber-700" : "text-emerald-700"}>{needed > 0 ? `${needed} Action Needed` : "All clear"}</span>,
      detail: [...(acts?.absent ? ["absent today"] : []), plural(count(acts?.gate_passes), "gate pass").replace("passs", "passes"), plural(count(acts?.bus_delays), "bus delay"), plural(count(acts?.unread_notices), "unread notice")].join(" · "),
    },
  ];
}
