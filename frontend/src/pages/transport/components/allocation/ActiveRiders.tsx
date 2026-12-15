/** Active Riders & Bus Passes (T3 tab 1): searchable allocation roster with
 * Route/Stop/Shift/Fee filters and the pass/transfer/cancel row actions. */
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { BadgeCheck, ArrowRightLeft, XCircle } from "lucide-react";
import type { RiderAllocation, TransportRouteDetail } from "@/services/transportService";

const FEE_TONE: Record<string, string> = { paid: "approved", due: "pending", unbilled: "neutral" };
const FEE_LABEL: Record<string, string> = { paid: "Fee paid", due: "Fee due", unbilled: "Not billed" };

export function ActiveRiders({
  riders,
  routes,
  loading,
  canManage,
  onViewPass,
  onTransfer,
  onCancel,
}: {
  riders: RiderAllocation[];
  routes: TransportRouteDetail[];
  loading: boolean;
  canManage: boolean;
  onViewPass: (rider: RiderAllocation) => void;
  onTransfer: (rider: RiderAllocation) => void;
  onCancel: (rider: RiderAllocation) => void;
}) {
  const columns: DataTableColumn<RiderAllocation>[] = [
    {
      key: "student_name",
      header: "Rider",
      render: (r) => (
        <span>
          <span className="block font-medium text-ink-strong">{r.student_name}</span>
          <span className="block text-xs text-ink-500">ID {r.member_id}</span>
        </span>
      ),
    },
    { key: "pass_number", header: "Bus pass", className: "tabular-nums" },
    {
      key: "route",
      header: "Route / Stop",
      render: (r) => (
        <span className="text-sm">
          {r.route_code || r.route_name || `Route ${r.route_id}`}
          <span className="block text-xs text-ink-500">{r.stop_name ?? "—"}</span>
        </span>
      ),
    },
    { key: "shift", header: "Shift", render: (r) => <StatusBadge status="neutral" label={r.shift} /> },
    {
      key: "pickup_time",
      header: "Pickup",
      render: (r) => r.pickup_time || "—",
    },
    {
      key: "fee_status",
      header: "Fee (Finance)",
      render: (r) => (
        <StatusBadge status={FEE_TONE[r.fee_status ?? "unbilled"] ?? "neutral"} label={FEE_LABEL[r.fee_status ?? "unbilled"] ?? "—"} />
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="outline" size="sm" onClick={() => onViewPass(r)} aria-label={`View bus pass for ${r.student_name}`}>
            <BadgeCheck size={13} /> Pass
          </Button>
          {canManage ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onTransfer(r)}
                aria-label={`Transfer ${r.student_name}`}
              >
                <ArrowRightLeft size={13} /> Transfer
              </Button>
              <button
                type="button"
                aria-label={`Cancel allocation for ${r.student_name}`}
                className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                onClick={() => onCancel(r)}
              >
                <XCircle size={15} />
              </button>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <DataTable<RiderAllocation>
      rows={riders}
      loading={loading}
      rowKey={(r) => r.id}
      searchKeys={["student_name", "pass_number", "route_name", "stop_name"]}
      searchPlaceholder="Search rider, pass, route…"
      filters={[
        {
          key: "route", label: "Route",
          options: routes.map((r) => ({ label: r.route_code || r.name, value: String(r.id) })),
          predicate: (row, value) => String(row.route_id) === value,
        },
        {
          key: "shift", label: "Shift",
          options: [
            { label: "Morning", value: "MORNING" },
            { label: "Evening", value: "EVENING" },
            { label: "Both", value: "BOTH" },
          ],
          predicate: (row, value) => row.shift === value,
        },
        {
          key: "fee_status", label: "Fee",
          options: [
            { label: "Paid", value: "paid" },
            { label: "Due", value: "due" },
            { label: "Not billed", value: "unbilled" },
          ],
          predicate: (row, value) => (row.fee_status ?? "unbilled") === value,
        },
      ]}
      exportCsv={{ filename: "transport-riders" }}
      emptyTitle="No active riders"
      emptyDescription="Allocate the first rider from the Allocate tab."
      columns={columns}
    />
  );
}
