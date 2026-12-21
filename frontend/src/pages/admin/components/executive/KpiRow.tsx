import { KpiStrip, type CanvasKpi } from "@/components/analytics/DashboardCanvas";
import type { AdminDashboard } from "@/types/campus-admin";
import { count, percent, rupees, signedPercent } from "./format";

/** Exactly four equal cards. Every value goes through a safe formatter, so an empty campus reads 0, ₹0 and 0%. */
export function kpiItems(d: AdminDashboard | undefined): CanvasKpi[] {
  const k = d?.kpis;
  const o = d?.overview;
  const yoy = signedPercent(o?.enrollment_yoy_pct);
  const reg = o?.registers_today;
  return [
    { label: "Active Enrollment", value: `${count(k?.active_students)} Students`, detail: `${count(k?.active_staff)} Staff${yoy ? ` • ${yoy} YoY` : ""}`, deltaTone: "neutral" },
    { label: "Campus Attendance", value: percent(k?.campus_attendance_pct), detail: reg && reg.batches_total ? `${count(reg.batches_marked)} of ${count(reg.batches_total)} registers logged today` : "Today's logged registers" },
    { label: "Fee Collection Rate", value: percent(k?.fee_collection_rate), detail: `${rupees(k?.total_collected)} collected` },
    { label: "Pending Approvals", value: `${count(k?.pending_approvals)} Items`, detail: "Finance, Leave & Certs" },
  ];
}

export function KpiRow({ data, loading }: { data: AdminDashboard | undefined; loading: boolean }) {
  return <KpiStrip items={kpiItems(data)} loading={loading} />;
}
