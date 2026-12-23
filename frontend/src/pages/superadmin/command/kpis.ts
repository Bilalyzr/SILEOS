/** The four headline cards. */
import type { CanvasKpi } from "@/components/analytics/DashboardCanvas";
import type { DashboardRange, SuperadminDashboard } from "@/types/governance";
import { count, money, num, percent, signedMoney } from "./format";

export const RANGE_OPTIONS: { value: DashboardRange; label: string }[] = [
  { value: "24h", label: "24H" }, { value: "7d", label: "7D" }, { value: "30d", label: "30D" }, { value: "fy", label: "FY" },
];

export function buildKpis(data: SuperadminDashboard | undefined, range: DashboardRange): CanvasKpi[] {
  const k = data?.kpis;
  const period = RANGE_OPTIONS.find((r) => r.value === range)?.label ?? "";
  const q = k?.queue;
  return [
    { label: "Active Campus Users", value: `${count(k?.users.active)} / ${count(k?.users.seats)}`,
      detail: `${percent(k?.users.seatPct)} of plan quota • ${count(k?.users.seenInPeriod)} seen (${period})` },
    { label: "Institution Collection", value: money(k?.collection.collected),
      detail: `${percent(k?.collection.collectionRatePct)} of all billed collected • Net ${signedMoney(k?.collection.net)} (${period})` },
    { label: "Security & Auth Health", value: `${percent(k?.security.healthPct)} ${num(k?.security.healthPct) >= 100 ? "Healthy" : "Degraded"}`,
      detail: `${count(k?.security.failedLogins)} failed logins (${period})` },
    { label: "Critical Governance Queue", value: `${count(q?.critical)} Critical`,
      detail: `${count(q?.integrations)} integrations • ${count(q?.failedOverrides)} overrides • ${count(q?.quota)} quota` },
  ];
}
