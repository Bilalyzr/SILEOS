/** Finance Fleet Sync panel (T5 RBAC sheet): the read-only transport cost /
 * fee surfaces Finance owns — fleet cost breakdown (asset, insurance, fuel,
 * maintenance, cost/km), fee-zone slabs and crew payroll — served from the
 * FLEET_READ endpoints without opening any Transport page. */
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { transportService, type FeeZone, type VehicleCostRow } from "@/services/transportService";

export function FinanceFleetSync({ iid }: { iid: number }) {
  const costs = useQuery({
    queryKey: ["transport", "fleet-costs", iid],
    queryFn: () => transportService.fleetCosts(iid),
  });
  const zones = useQuery({
    queryKey: ["transport", "fee-zones", iid],
    queryFn: () => transportService.feeZones(iid),
  });
  const staff = useQuery({
    queryKey: ["transport", "fleet-staff", iid],
    queryFn: () => transportService.staff(iid),
  });
  const vehicles = useQuery({
    queryKey: ["transport", "fleet-vehicles", iid],
    queryFn: () => transportService.vehicles(iid),
  });

  const rows = costs.data ?? [];
  const totals = rows.reduce(
    (acc, c) => ({
      asset: acc.asset + (c.asset_cost ?? 0),
      insurance: acc.insurance + c.insurance_cost,
      fuel: acc.fuel + c.fuel_cost,
      maint: acc.maint + c.maintenance_cost,
    }),
    { asset: 0, insurance: 0, fuel: 0, maint: 0 },
  );
  const payroll = (staff.data ?? []).reduce(
    (sum, s) => sum + (s.monthly_salary ?? 0),
    0,
  );
  const insuranceFromDocs = (vehicles.data ?? []).reduce(
    (sum, v) => sum + (v.documents ?? []).reduce((s, d) => s + (d.premium_cost ?? 0), 0),
    0,
  );

  const columns: DataTableColumn<VehicleCostRow>[] = [
    { key: "reg_number", header: "Vehicle" },
    {
      key: "asset_cost",
      header: "Asset value",
      render: (c) => <span className="tabular-nums">{c.asset_cost != null ? `₹${c.asset_cost.toLocaleString("en-IN")}` : "—"}</span>,
    },
    {
      key: "insurance_cost",
      header: "Insurance",
      render: (c) => <span className="tabular-nums">₹{c.insurance_cost.toLocaleString("en-IN")}</span>,
    },
    {
      key: "fuel_cost",
      header: "Fuel",
      render: (c) => <span className="tabular-nums">₹{c.fuel_cost.toLocaleString("en-IN")}</span>,
    },
    {
      key: "maintenance_cost",
      header: "Maintenance",
      render: (c) => <span className="tabular-nums">₹{c.maintenance_cost.toLocaleString("en-IN")}</span>,
    },
    {
      key: "cost_per_km",
      header: "Cost / km",
      render: (c) => <span className="tabular-nums">{c.cost_per_km != null ? `₹${c.cost_per_km}` : "—"}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-600">
        Read-only sync from Transport: fleet costs, fee slabs and crew payroll — updated automatically as the
        transport office logs fuel, repairs and passes.
      </p>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="Fleet cost totals">
        <Kpi label="Fleet asset value" value={`₹${Math.round(totals.asset).toLocaleString("en-IN")}`} />
        <Kpi label="Insurance premiums" value={`₹${Math.round(insuranceFromDocs || totals.insurance).toLocaleString("en-IN")}`} />
        <Kpi label="Fuel spend" value={`₹${Math.round(totals.fuel).toLocaleString("en-IN")}`} />
        <Kpi label="Maintenance" value={`₹${Math.round(totals.maint).toLocaleString("en-IN")}`} />
        <Kpi label="Crew payroll (monthly)" value={`₹${Math.round(payroll).toLocaleString("en-IN")}`} />
      </div>

      <div>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-400">Per-vehicle cost breakdown</h4>
        <DataTable<VehicleCostRow>
          rows={rows}
          loading={costs.isFetching}
          rowKey={(c) => c.vehicle_id}
          searchKeys={["reg_number"]}
          searchPlaceholder="Search vehicle…"
          exportCsv={{ filename: "fleet-cost-sync" }}
          emptyTitle="No transport fleet yet"
          emptyDescription="Costs appear as the transport office registers vehicles and logs expenses."
          columns={columns}
        />
      </div>

      <div>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-400">Transport fee zones & slabs</h4>
        <DataTable<FeeZone>
          rows={zones.data ?? []}
          loading={zones.isFetching}
          rowKey={(z) => z.id}
          searchKeys={["name"]}
          searchPlaceholder="Search slab…"
          exportCsv={{ filename: "transport-fee-zones-sync" }}
          emptyTitle="No fee zones"
          columns={[
            { key: "name", header: "Zone / slab" },
            {
              key: "monthly_fee",
              header: "Monthly fee",
              render: (z) => <span className="tabular-nums">₹{z.monthly_fee.toLocaleString("en-IN")} / month</span>,
            },
          ] as DataTableColumn<FeeZone>[]}
        />
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border p-3" style={{ borderColor: "#e4e7ec", background: "#fff" }}>
      <p className="text-xs text-ink-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-ink-strong">{value}</p>
    </div>
  );
}
