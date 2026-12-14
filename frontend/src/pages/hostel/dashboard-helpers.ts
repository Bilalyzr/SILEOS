/** Pure helpers for the Hostel Operations dashboard. */
import type { HostelDashboard } from "@/api/campus-hostel";
import type { CanvasKpi } from "@/components/analytics/DashboardCanvas";

export type Period = "today" | "7D" | "30D";
export const PERIOD_DAYS: Record<Period, 1 | 7 | 30> = { today: 1, "7D": 7, "30D": 30 };
export const PERIOD_OPTIONS: readonly { value: Period; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7D", label: "7D" },
  { value: "30D", label: "30D" },
];

/** The semantic palette: navy for occupied beds, emerald for free, amber for maintenance. No other hues. */
export const BED_COLORS = { occupied: "#454c58", available: "#3d8b5f", maintenance: "#d99a2b", reserved: "#8a93a0" } as const;

const pct = (value: number | null): string => (value === null ? "—" : `${value.toFixed(1)}%`);

/** Exactly four KPI cards, in the order the warden reads them. */
export function kpisFrom(d: HostelDashboard): CanvasKpi[] {
  return [
    { label: "Bed occupancy", value: pct(d.occupancy.pct), delta: `${d.occupancy.occupied} / ${d.occupancy.beds} beds`, deltaTone: "neutral" },
    {
      label: "Night roll call",
      value: d.roll_call.present_pct === null ? "—" : `${pct(d.roll_call.present_pct)} Present`,
      delta: d.roll_call.sessions === 0 ? "No roll call taken" : `${d.roll_call.unexcused} Unexcused`,
      deltaTone: d.roll_call.unexcused > 0 ? "bad" : "good",
    },
    { label: "Active / overdue outings", value: `${d.outings.out} Out`, delta: `${d.outings.overdue} Overdue`, deltaTone: d.outings.overdue > 0 ? "bad" : "good" },
    { label: "Open maintenance", value: `${d.maintenance.open} Open`, delta: `${d.maintenance.urgent} Critical/SLA`, deltaTone: d.maintenance.urgent > 0 ? "bad" : "good" },
  ];
}

/** True when there is nothing to chart (no beds at all). */
export const hasBeds = (d: HostelDashboard): boolean => d.occupancy.beds > 0;
export const hasTrend = (d: HostelDashboard): boolean => d.trend.some((p) => p.roll_call_pct !== null || p.dinner_plates > 0);
