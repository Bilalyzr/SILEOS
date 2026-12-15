/** Fuel History table (T4): fleet-wide fills with computed km/L; fills more
 * than 20% below their vehicle's average carry an amber low-mileage badge. */
import { useMemo } from "react";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { toCsv, downloadCsv } from "@/components/shared/ExportCsvButton";
import type { FuelLogRow } from "@/services/transportService";

export function FuelHistory({ logs }: { logs: FuelLogRow[] }) {
  const vehicleAvg = useMemo(() => {
    const map = new Map<number, { sum: number; n: number }>();
    for (const l of logs) {
      if (l.km_per_liter == null) continue;
      const cur = map.get(l.vehicle_id) ?? { sum: 0, n: 0 };
      cur.sum += l.km_per_liter;
      cur.n += 1;
      map.set(l.vehicle_id, cur);
    }
    const avg = new Map<number, number>();
    for (const [id, { sum, n }] of map) avg.set(id, sum / n);
    return avg;
  }, [logs]);

  const isLow = (l: FuelLogRow) => {
    const avg = vehicleAvg.get(l.vehicle_id);
    return l.km_per_liter != null && avg != null && l.km_per_liter < avg * 0.8;
  };

  const rows = useMemo(
    () => logs.map((l) => ({ ...l, low: isLow(l) })),
    [logs, vehicleAvg], // eslint-disable-line react-hooks/exhaustive-deps -- isLow closes over vehicleAvg
  );

  const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { key: "reg_number", header: "Vehicle" },
    { key: "fueled_on", header: "Date" },
    { key: "odometer_km", header: "Odometer", render: (r) => <span className="tabular-nums">{r.odometer_km.toLocaleString("en-IN")} km</span> },
    { key: "liters", header: "Liters", render: (r) => <span className="tabular-nums">{r.liters}</span> },
    { key: "rate_per_liter", header: "Rate/L", render: (r) => <span className="tabular-nums">₹{r.rate_per_liter}</span> },
    { key: "total_cost", header: "Total", render: (r) => <span className="tabular-nums">₹{r.total_cost.toLocaleString("en-IN")}</span> },
    {
      key: "km_per_liter",
      header: "km/L",
      render: (r) => (
        <span className="inline-flex items-center gap-2">
          <span className="tabular-nums font-medium text-ink-strong">
            {r.km_per_liter != null ? `${r.km_per_liter} km/L` : "—"}
          </span>
          {r.low ? <StatusBadge status="pending" label="▼ low vs avg" /> : null}
        </span>
      ),
    },
    { key: "receipt_ref", header: "Receipt", render: (r) => r.receipt_ref || "—" },
  ];

  const exportCsv = () => {
    downloadCsv(
      "fuel-history",
      toCsv(
        ["Vehicle", "Date", "Odometer", "Liters", "Rate", "Total", "km/L", "Receipt"],
        logs.map((l) => [l.reg_number, l.fueled_on, l.odometer_km, l.liters, l.rate_per_liter, l.total_cost, l.km_per_liter ?? "", l.receipt_ref]),
      ),
    );
  };

  return (
    <div className="space-y-2">
      <DataTable<(typeof rows)[number]>
        rows={rows}
        rowKey={(r) => r.id}
        searchKeys={["reg_number", "receipt_ref"]}
        searchPlaceholder="Search vehicle, receipt…"
        filters={[
          {
            key: "low", label: "Mileage",
            options: [{ label: "Low-mileage fills", value: "low" }],
            predicate: (row, value) => (value === "low" ? row.low : true),
          },
        ]}
        toolbarExtra={
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-pill border border-ink-900/15 bg-limestone-50 px-3 py-2 text-sm text-ink-900 hover:bg-ink-900/5"
          >
            Export CSV
          </button>
        }
        emptyTitle="No fuel entries"
        emptyDescription="Log the first fill to start mileage tracking."
        columns={columns}
      />
    </div>
  );
}
