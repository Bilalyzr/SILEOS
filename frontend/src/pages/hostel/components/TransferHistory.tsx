import type { HostelTransfer } from "@/api/campus-hostel";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { formatDate } from "@/components/institutions/CampusOsPrimitives";

const columns: DataTableColumn<HostelTransfer>[] = [
  { key: "student_name", header: "Resident", render: (r) => r.student_name ?? "—" },
  { key: "from_label", header: "From" },
  { key: "to_label", header: "To" },
  { key: "reason", header: "Reason", render: (r) => r.reason || "—" },
  { key: "created_at", header: "When", render: (r) => formatDate(r.created_at), searchValue: (r) => r.created_at ?? "" },
];

export function TransferHistory({ rows, loading }: { rows: readonly HostelTransfer[]; loading: boolean }) {
  return (
    <DataTable<HostelTransfer>
      columns={columns}
      rows={rows}
      rowKey={(r) => r.id}
      loading={loading}
      searchKeys={["student_name", "from_label", "to_label", "reason"]}
      searchPlaceholder="Search transfers…"
      emptyTitle="No transfers yet"
      emptyDescription="Moves between rooms are listed here."
      pageSize={10}
    />
  );
}
