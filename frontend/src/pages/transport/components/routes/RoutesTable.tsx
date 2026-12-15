/** Routes table (T2): code, name, shift, vehicle & driver, stops, distance,
 * seat-occupancy progress. Row click opens the stops timeline drawer. */
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { Pencil } from "lucide-react";
import type { TransportRouteDetail, RouteShift, RouteStatus } from "@/services/transportService";
import { SHIFT_LABEL, ROUTE_STATUS_TONE, occupancyPct } from "../transport-helpers";

interface Props {
  routes: TransportRouteDetail[];
  loading: boolean;
  onOpen: (route: TransportRouteDetail) => void;
  onEdit: (route: TransportRouteDetail) => void;
}

export function RoutesTable({ routes, loading, onOpen, onEdit }: Props) {
  const columns: DataTableColumn<TransportRouteDetail>[] = [
    { key: "route_code", header: "Code", render: (r) => r.route_code || `R${r.id}` },
    {
      key: "name",
      header: "Route",
      render: (r) => (
        <span>
          <span className="block font-medium text-ink-strong">{r.name}</span>
          <span className="block text-xs text-ink-500">
            {r.start_point || "—"} → {r.end_point || "Campus"}
          </span>
        </span>
      ),
    },
    { key: "shift", header: "Shift", render: (r) => <StatusBadge status="neutral" label={SHIFT_LABEL[r.shift] ?? r.shift} /> },
    {
      key: "vehicle",
      header: "Vehicle / Driver",
      render: (r) => (
        <span className="text-sm">
          {r.vehicle_number || "—"}
          <span className="block text-xs text-ink-500">{r.driver_name || "No driver"}</span>
        </span>
      ),
    },
    { key: "stops_count", header: "Stops", render: (r) => String(r.stops.length) },
    {
      key: "distance",
      header: "Distance",
      render: (r) => (r.total_distance_km != null ? `${r.total_distance_km} km` : "—"),
    },
    {
      key: "occupancy",
      header: "Seats",
      render: (r) => {
        const pct = occupancyPct(r.occupied, r.capacity);
        return (
          <div className="w-32" aria-label={`${r.occupied} of ${r.capacity} seats taken`}>
            <div className="flex items-center justify-between text-xs text-ink-600">
              <span className="tabular-nums">
                {r.occupied} / {r.capacity}
              </span>
              <span className="tabular-nums">{pct}%</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-ink-900/10">
              <div
                className={`h-1.5 rounded-full ${pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-orange-400" : "bg-emerald-500"}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      key: "route_status",
      header: "Status",
      render: (r) => <StatusBadge status={ROUTE_STATUS_TONE[r.route_status] ?? "neutral"} label={r.route_status} />,
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <PermissionGate permission="transport.routes.edit">
          <Button
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(r);
            }}
          >
            <Pencil size={13} /> Edit
          </Button>
        </PermissionGate>
      ),
    },
  ];

  return (
    <DataTable<TransportRouteDetail>
      rows={routes}
      loading={loading}
      rowKey={(r) => r.id}
      searchKeys={["name", "route_code", "vehicle_number", "driver_name"]}
      searchPlaceholder="Search route, code, driver…"
      filters={[
        {
          key: "shift", label: "Shift",
          options: [
            { label: "Morning", value: "MORNING" },
            { label: "Evening", value: "EVENING" },
            { label: "Both", value: "BOTH" },
          ],
          predicate: (row, value) => (row.shift as RouteShift) === value,
        },
        {
          key: "route_status", label: "Status",
          options: [
            { label: "Active", value: "ACTIVE" },
            { label: "Suspended", value: "SUSPENDED" },
            { label: "Draft", value: "DRAFT" },
          ],
          predicate: (row, value) => (row.route_status as RouteStatus) === value,
        },
      ]}
      exportCsv={{ filename: "transport-routes" }}
      emptyTitle="No routes yet"
      emptyDescription="Create the first route to start the transport board."
      columns={columns}
      onRowClick={onOpen}
    />
  );
}
