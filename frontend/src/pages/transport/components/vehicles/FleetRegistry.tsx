/** Fleet Registry (T2): filterable table with capacity, assigned route,
 * odometer and compliance health. Row click opens the vehicle drawer. */
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { TransportVehicle } from "@/services/transportService";
import { VEHICLE_STATUS_TONE, COMPLIANCE_TONE, COMPLIANCE_LABEL, overallCompliance } from "../transport-helpers";

export function FleetRegistry({
  vehicles,
  routes,
  loading,
  onOpen,
}: {
  vehicles: TransportVehicle[];
  routes: { id: number; name: string; assigned_vehicle_id?: number | null }[];
  loading: boolean;
  onOpen: (vehicle: TransportVehicle) => void;
}) {
  const routeOf = (vehicleId: number) => routes.find((r) => r.assigned_vehicle_id === vehicleId)?.name;

  const columns: DataTableColumn<TransportVehicle>[] = [
    {
      key: "reg_number",
      header: "Reg No",
      render: (v) => (
        <span>
          <span className="block font-medium text-ink-strong">{v.reg_number}</span>
          <span className="block text-xs text-ink-500">{v.make_model || v.vehicle_code || v.vehicle_type}</span>
        </span>
      ),
    },
    { key: "vehicle_type", header: "Type" },
    { key: "seating_capacity", header: "Capacity" },
    {
      key: "route",
      header: "Assigned route",
      render: (v) => routeOf(v.id) ?? "—",
    },
    {
      key: "current_odometer_km",
      header: "Odometer",
      render: (v) => <span className="tabular-nums">{v.current_odometer_km.toLocaleString("en-IN")} km</span>,
    },
    { key: "fuel_type", header: "Fuel" },
    {
      key: "status",
      header: "Status",
      render: (v) => <StatusBadge status={VEHICLE_STATUS_TONE[v.status] ?? "neutral"} label={v.status.replace("_", " ")} />,
    },
    {
      key: "compliance",
      header: "Compliance",
      render: (v) => {
        const health = overallCompliance(v.documents ?? []);
        return <StatusBadge status={COMPLIANCE_TONE[health]} label={COMPLIANCE_LABEL[health]} />;
      },
    },
  ];

  return (
    <DataTable<TransportVehicle>
      rows={vehicles}
      loading={loading}
      rowKey={(v) => v.id}
      searchKeys={["reg_number", "make_model", "vehicle_code"]}
      searchPlaceholder="Search registration, model…"
      filters={[
        {
          key: "vehicle_type", label: "Type",
          options: ["BUS", "MINI_BUS", "VAN", "CAR"].map((t) => ({ label: t.replace("_", " "), value: t })),
          predicate: (row, value) => row.vehicle_type === value,
        },
        {
          key: "fuel_type", label: "Fuel",
          options: ["DIESEL", "PETROL", "CNG", "EV"].map((t) => ({ label: t, value: t })),
          predicate: (row, value) => row.fuel_type === value,
        },
        {
          key: "status", label: "Status",
          options: [
            { label: "Active", value: "ACTIVE" },
            { label: "Under maintenance", value: "UNDER_MAINTENANCE" },
            { label: "Idle", value: "IDLE" },
            { label: "Retired", value: "RETIRED" },
          ],
          predicate: (row, value) => row.status === value,
        },
      ]}
      exportCsv={{ filename: "fleet-registry" }}
      emptyTitle="No vehicles"
      emptyDescription="Add the first vehicle to build the fleet."
      columns={columns}
      onRowClick={onOpen}
    />
  );
}
