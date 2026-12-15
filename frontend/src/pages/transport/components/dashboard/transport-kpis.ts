/** Transport Operations dashboard (T5) — the 4 uniform KPI cards for Band 1:
 * Active Fleet, Seat Utilization, Compliance Alerts, Monthly Fleet Cost. */
import type { CanvasKpi } from "@/components/analytics/DashboardCanvas";
import type { TransportRouteDetail, TransportVehicle } from "@/services/transportService";
import { overallCompliance } from "../transport-helpers";

export function transportKpis(
  routes: TransportRouteDetail[],
  vehicles: TransportVehicle[],
  monthFuel: number,
  monthMaint: number,
): CanvasKpi[] {
  const active = vehicles.filter((v) => v.status === "ACTIVE").length;
  const inGarage = vehicles.filter((v) => v.status === "UNDER_MAINTENANCE").length;
  const capacity = routes.reduce((sum, r) => sum + r.capacity, 0);
  const occupied = routes.reduce((sum, r) => sum + r.occupied, 0);
  const utilPct = capacity > 0 ? ((occupied / capacity) * 100).toFixed(1) : "0.0";

  let expiring = 0;
  let expired = 0;
  for (const v of vehicles) {
    for (const d of v.documents ?? []) {
      if (d.computed_status === "EXPIRING_SOON") expiring += 1;
      if (d.computed_status === "EXPIRED") expired += 1;
    }
    const staffDocs = v.documents ?? [];
    void staffDocs;
  }

  const total = monthFuel + monthMaint;
  return [
    {
      label: "Active fleet",
      value: `${active} / ${vehicles.length}`,
      delta: inGarage > 0 ? `${inGarage} in garage` : "all buses on duty",
      deltaTone: inGarage > 0 ? "neutral" : "good",
    },
    {
      label: "Seat utilization",
      value: `${utilPct}%`,
      delta: `${occupied.toLocaleString("en-IN")} / ${capacity.toLocaleString("en-IN")} seats`,
      deltaTone: "neutral",
    },
    {
      label: "Compliance alerts",
      value: `${expiring + expired}`,
      delta: `${expiring} expiring · ${expired} expired`,
      deltaTone: expired > 0 ? "bad" : expiring > 0 ? "neutral" : "good",
    },
    {
      label: "Monthly fleet cost",
      value: `₹${((total) / 100000).toFixed(2)}L`,
      delta: `fuel ₹${Math.round(monthFuel).toLocaleString("en-IN")} · maint ₹${Math.round(monthMaint).toLocaleString("en-IN")}`,
      deltaTone: "neutral",
    },
  ];
}

/** Compliance rows for the Band-3 action strip (max 5, worst first). */
export function complianceRows(
  vehicles: TransportVehicle[],
  staff: { id: number; name: string; license_expires_at?: string | null; license_status?: string }[],
): { id: string; primary: string; secondary: string; status: string }[] {
  type Row = { id: string; primary: string; secondary: string; status: string; rank: number };
  const rows: Row[] = [];
  for (const v of vehicles) {
    for (const d of v.documents ?? []) {
      if (d.computed_status === "VALID") continue;
      rows.push({
        id: `doc-${d.id}`,
        primary: `${d.doc_type.replace("_", " ")} — ${v.reg_number}`,
        secondary: `expires ${d.expires_at}`,
        status: d.computed_status === "EXPIRED" ? "Expired" : "Expiring ≤30d",
        rank: d.computed_status === "EXPIRED" ? 2 : 1,
      });
    }
  }
  for (const s of staff) {
    if (s.license_status === "EXPIRED" || s.license_status === "EXPIRING_SOON") {
      rows.push({
        id: `lic-${s.id}`,
        primary: `Licence — ${s.name}`,
        secondary: s.license_expires_at ? `expires ${s.license_expires_at}` : "",
        status: s.license_status === "EXPIRED" ? "Expired" : "Expiring ≤30d",
        rank: s.license_status === "EXPIRED" ? 2 : 1,
      });
    }
  }
  return rows
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 5)
    .map(({ rank, ...r }) => r);
}

/** Open repairs + active breakdowns for the Band-3 action strip (max 5). */
export function openRepairs(
  tickets: { id: number; title: string; reg_number: string; status: string; ticket_type: string }[],
  incidents: { id: number; incident_type: string; severity: string; route_name: string; resolved: boolean }[],
): { id: string; primary: string; secondary: string; status: string }[] {
  const repairRows = tickets
    .filter((t) => t.status !== "COMPLETED")
    .map((t) => ({
      id: `t-${t.id}`,
      primary: `${t.title} — ${t.reg_number}`,
      secondary: t.ticket_type.replace(/_/g, " "),
      status: t.status.replace("_", " "),
    }));
  const incidentRows = incidents
    .filter((i) => !i.resolved)
    .map((i) => ({
      id: `i-${i.id}`,
      primary: `${i.incident_type.replace("_", " ")} — ${i.route_name}`,
      secondary: i.severity,
      status: i.severity,
    }));
  return [...incidentRows, ...repairRows].slice(0, 5);
}

/**unused guard for overallCompliance import retained for KPI readability */
export const _fleetComplianceHealth = (vehicles: TransportVehicle[]) =>
  vehicles.map((v) => overallCompliance(v.documents ?? []));
