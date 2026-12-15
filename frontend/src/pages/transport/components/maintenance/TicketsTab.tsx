/** Service & Repair Tickets tab (T4): filterable ticket table (vehicle/type/
 * status) with row click opening the status-workflow drawer. */
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { MaintenanceTicket } from "@/services/transportService";

const TONE: Record<string, string> = { OPEN: "pending", IN_GARAGE: "rejected", COMPLETED: "approved" };

export function TicketsTab({
  tickets,
  loading,
  onOpen,
}: {
  tickets: MaintenanceTicket[];
  loading: boolean;
  onOpen: (ticket: MaintenanceTicket) => void;
}) {
  const columns: DataTableColumn<MaintenanceTicket>[] = [
    { key: "reg_number", header: "Vehicle" },
    { key: "title", header: "Ticket", render: (t) => <span className="font-medium text-ink-strong">{t.title}</span> },
    { key: "ticket_type", header: "Type", render: (t) => t.ticket_type.replace(/_/g, " ") },
    { key: "vendor_name", header: "Vendor", render: (t) => t.vendor_name || "—" },
    {
      key: "estimated_cost",
      header: "Est.",
      render: (t) => <span className="tabular-nums">{t.estimated_cost != null ? `₹${t.estimated_cost.toLocaleString("en-IN")}` : "—"}</span>,
    },
    {
      key: "actual_cost",
      header: "Actual",
      render: (t) => <span className="tabular-nums">{t.actual_cost != null ? `₹${t.actual_cost.toLocaleString("en-IN")}` : "—"}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (t) => <StatusBadge status={TONE[t.status] ?? "neutral"} label={t.status.replace("_", " ")} />,
    },
  ];

  return (
    <DataTable<MaintenanceTicket>
      rows={tickets}
      loading={loading}
      rowKey={(t) => t.id}
      searchKeys={["reg_number", "title", "vendor_name"]}
      searchPlaceholder="Search vehicle, title, vendor…"
      filters={[
        {
          key: "ticket_type", label: "Type",
          options: ["PREVENTIVE_SERVICE", "BREAKDOWN_REPAIR", "TYRE_BATTERY", "INSPECTION"].map((t) => ({
            label: t.replace(/_/g, " "), value: t,
          })),
          predicate: (row, value) => row.ticket_type === value,
        },
        {
          key: "status", label: "Status",
          options: [
            { label: "Open", value: "OPEN" },
            { label: "In garage", value: "IN_GARAGE" },
            { label: "Completed", value: "COMPLETED" },
          ],
          predicate: (row, value) => row.status === value,
        },
      ]}
      exportCsv={{ filename: "maintenance-tickets" }}
      emptyTitle="No tickets"
      emptyDescription="Create the first service or repair ticket."
      columns={columns}
      onRowClick={onOpen}
    />
  );
}
