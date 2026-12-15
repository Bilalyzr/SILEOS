/** Fleet Cost Summary (T4 tab 3): per-vehicle fuel + maintenance + total +
 * cost-per-km breakdown, CSV export, with the read-only Finance sync note. */
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { VehicleCostRow } from "@/services/transportService";

export function CostSummary({ costs, loading }: { costs: VehicleCostRow[]; loading: boolean }) {
  const totals = costs.reduce(
    (acc, c) => ({
      fuel: acc.fuel + c.fuel_cost,
      maint: acc.maint + c.maintenance_cost,
      total: acc.total + c.total_cost,
    }),
    { fuel: 0, maint: 0, total: 0 },
  );

  const columns: DataTableColumn<VehicleCostRow>[] = [
    {
      key: "reg_number",
      header: "Vehicle",
      render: (c) => (
        <span>
          <span className="block font-medium text-ink-strong">{c.reg_number}</span>
          <span className="block text-xs text-ink-500">{c.vehicle_type.replace("_", " ")}</span>
        </span>
      ),
    },
    { key: "fuel_cost", header: "Fuel", render: (c) => <span className="tabular-nums">₹{c.fuel_cost.toLocaleString("en-IN")}</span> },
    {
      key: "maintenance_cost",
      header: "Maintenance",
      render: (c) => (
        <span className="tabular-nums">
          ₹{c.maintenance_cost.toLocaleString("en-IN")}
          {c.open_tickets > 0 ? <span className="ml-1 text-xs text-orange-600">({c.open_tickets} open)</span> : null}
        </span>
      ),
    },
    {
      key: "total_cost",
      header: "Total",
      render: (c) => <span className="tabular-nums font-semibold text-ink-strong">₹{c.total_cost.toLocaleString("en-IN")}</span>,
    },
    {
      key: "tracked_distance_km",
      header: "Distance",
      render: (c) => <span className="tabular-nums">{c.tracked_distance_km ? `${c.tracked_distance_km.toLocaleString("en-IN")} km` : "—"}</span>,
    },
    {
      key: "cost_per_km",
      header: "Cost / km",
      render: (c) => <span className="tabular-nums">{c.cost_per_km != null ? `₹${c.cost_per_km}` : "—"}</span>,
    },
    { key: "avg_km_per_liter", header: "Avg km/L", render: (c) => <span className="tabular-nums">{c.avg_km_per_liter ?? "—"}</span> },
    {
      key: "status",
      header: "Fleet status",
      render: (c) => (
        <StatusBadge
          status={c.status === "ACTIVE" ? "approved" : c.status === "UNDER_MAINTENANCE" ? "rejected" : "neutral"}
          label={c.status.replace("_", " ")}
        />
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-600">
          Read-only for Finance — the same cost lines feed the Finance workspace cost visibility. Totals:{" "}
          <span className="tabular-nums font-medium text-ink-strong">
            fuel ₹{totals.fuel.toLocaleString("en-IN")} · maintenance ₹{totals.maint.toLocaleString("en-IN")} · ₹
            {totals.total.toLocaleString("en-IN")}
          </span>
        </p>
      </div>
      <DataTable<VehicleCostRow>
        rows={costs}
        loading={loading}
        rowKey={(c) => c.vehicle_id}
        searchKeys={["reg_number"]}
        searchPlaceholder="Search vehicle…"
        exportCsv={{ filename: "fleet-costs" }}
        emptyTitle="No cost data yet"
        emptyDescription="Fuel entries and maintenance tickets build this breakdown."
        columns={columns}
      />
    </div>
  );
}
