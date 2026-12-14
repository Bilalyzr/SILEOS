import type { ArchivedAllocation } from "@/api/campus-hostel";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { formatDate, formatMoney } from "@/components/institutions/CampusOsPrimitives";

const columns: DataTableColumn<ArchivedAllocation>[] = [
  { key: "student_name", header: "Resident", render: (r) => r.student_name ?? "—" },
  { key: "place", header: "Room", render: (r) => `${r.block_name ?? "—"} · ${r.room_number ?? "—"} · ${r.bed_code ?? "—"}`, searchValue: (r) => `${r.block_name} ${r.room_number}` },
  { key: "checked_in_on", header: "In", render: (r) => formatDate(r.checked_in_on), searchValue: (r) => r.checked_in_on },
  { key: "checked_out_on", header: "Out", render: (r) => formatDate(r.checked_out_on), searchValue: (r) => r.checked_out_on ?? "" },
  { key: "key", header: "Key", render: (r) => (r.clearance ? (r.clearance.key_returned ? "Returned" : "No") : "Not recorded") },
  { key: "damage", header: "Damage", render: (r) => (r.clearance ? (r.clearance.damage_charges ? formatMoney(r.clearance.damage_charges) : "None") : "Not recorded") },
  { key: "note", header: "Notes", render: (r) => r.clearance?.note || "—", searchValue: (r) => r.clearance?.note ?? "" },
];

/** Everyone who has left, with how they were cleared. Older checkouts show "Not recorded". */
export function VacatedArchive({ rows, loading }: { rows: readonly ArchivedAllocation[]; loading: boolean }) {
  return (
    <DataTable<ArchivedAllocation>
      columns={columns}
      rows={rows}
      rowKey={(r) => r.id}
      loading={loading}
      searchKeys={["student_name", "place", "note"]}
      searchPlaceholder="Search the archive…"
      emptyTitle="Nobody has vacated yet"
      pageSize={10}
    />
  );
}
