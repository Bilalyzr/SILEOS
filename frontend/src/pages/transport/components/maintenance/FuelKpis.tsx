/** Fuel & Mileage KPI strip (T4 tab 1): month spend, liters, fleet-average
 * km/L and low-mileage alert count. All values tabular-nums. */
import { useMemo } from "react";
import type { FuelLogRow } from "@/services/transportService";

export function FuelKpis({ logs }: { logs: FuelLogRow[] }) {
  const kpis = useMemo(() => {
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const thisMonth = logs.filter((l) => l.fueled_on.startsWith(monthPrefix));
    const spend = thisMonth.reduce((sum, l) => sum + l.total_cost, 0);
    const liters = thisMonth.reduce((sum, l) => sum + l.liters, 0);

    // Per-vehicle averages → fleet average + low-mileage fills (>20% below).
    const byVehicle = new Map<number, number[]>();
    for (const l of logs) {
      if (l.km_per_liter == null) continue;
      const list = byVehicle.get(l.vehicle_id) ?? [];
      list.push(l.km_per_liter);
      byVehicle.set(l.vehicle_id, list);
    }
    const vehicleAvg = new Map<number, number>();
    for (const [vehicleId, values] of byVehicle) {
      vehicleAvg.set(vehicleId, values.reduce((a, b) => a + b, 0) / values.length);
    }
    const fleetValues = [...vehicleAvg.values()];
    const fleetAvg = fleetValues.length
      ? fleetValues.reduce((a, b) => a + b, 0) / fleetValues.length
      : null;
    const lowFills = logs.filter((l) => {
      const avg = vehicleAvg.get(l.vehicle_id);
      return l.km_per_liter != null && avg != null && l.km_per_liter < avg * 0.8;
    }).length;
    return { spend, liters, fleetAvg, lowFills };
  }, [logs]);

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Fuel KPIs">
      <Kpi label="Fuel spend (this month)" value={`₹${kpis.spend.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`} />
      <Kpi label="Liters (this month)" value={`${kpis.liters.toLocaleString("en-IN", { maximumFractionDigits: 1 })} L`} />
      <Kpi
        label="Fleet avg mileage"
        value={kpis.fleetAvg != null ? `${kpis.fleetAvg.toFixed(1)} km/L` : "—"}
      />
      <Kpi label="Low-mileage alerts" value={String(kpis.lowFills)} tone={kpis.lowFills > 0 ? "warn" : "ok"} />
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "ok" | "warn" }) {
  return (
    <div className="rounded-xl border p-3" style={{ borderColor: "#e4e7ec", background: "#fff" }}>
      <p className="text-xs text-ink-500">{label}</p>
      <p
        className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "warn" ? "text-orange-600" : tone === "ok" ? "text-emerald-700" : "text-ink-strong"}`}
      >
        {value}
      </p>
    </div>
  );
}
