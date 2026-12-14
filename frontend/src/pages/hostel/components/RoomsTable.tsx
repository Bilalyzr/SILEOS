import type { HostelBlock, HostelRoom } from "@/api/campus-hostel";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { bedCounts } from "../hostel-helpers";

/** The same rooms as the matrix, as a searchable table. */
export function RoomsTable({ block, onOpen }: { block: HostelBlock; onOpen: (room: HostelRoom) => void }) {
  const columns: DataTableColumn<HostelRoom>[] = [
    { key: "number", header: "Room" },
    { key: "floor", header: "Floor", render: (r) => r.floor || "—" },
    { key: "room_type", header: "Type" },
    { key: "ac_type", header: "Air", render: (r) => (r.ac_type === "ac" ? "AC" : "Non-AC"), searchValue: (r) => r.ac_type },
    { key: "capacity", header: "Beds", render: (r) => r.beds.length },
    { key: "occupied", header: "Occupied", render: (r) => bedCounts(r.beds).occupied },
    { key: "free", header: "Free", render: (r) => bedCounts(r.beds).available },
    { key: "active", header: "Status", render: (r) => <StatusBadge status={r.active ? "active" : "closed"} />, searchValue: (r) => (r.active ? "active" : "closed") },
  ];
  return (
    <DataTable<HostelRoom>
      columns={columns}
      rows={block.rooms}
      rowKey={(r) => r.id}
      searchKeys={["number", "floor", "room_type", "ac_type"]}
      searchPlaceholder="Search rooms…"
      emptyTitle="No rooms yet"
      onRowClick={onOpen}
      pageSize={15}
    />
  );
}
