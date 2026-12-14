import { useMemo } from "react";
import type { HostelResident } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/shared/DataTable";
import { readable } from "@/components/institutions/CampusOsPrimitives";
import { FEE_LABEL, FeeBadge } from "./FeeBadge";

/** The directory: search plus Block, Floor, Meal plan and Fee status filters. */
export function ResidentsTable({ rows, loading, onOpen }: { rows: readonly HostelResident[]; loading: boolean; onOpen: (row: HostelResident) => void }) {
  const unique = (pick: (r: HostelResident) => string) => [...new Set(rows.map(pick))].filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const filters = useMemo<DataTableFilter<HostelResident>[]>(
    () => [
      { key: "block", label: "Block", options: unique((r) => r.block_name).map((v) => ({ label: v, value: v })), predicate: (r, v) => r.block_name === v },
      { key: "floor", label: "Floor", options: unique((r) => r.floor).map((v) => ({ label: `Floor ${v}`, value: v })), predicate: (r, v) => r.floor === v },
      { key: "meal", label: "Meal plan", options: [{ label: "Veg", value: "veg" }, { label: "Non-veg", value: "non_veg" }, { label: "Special", value: "special" }, { label: "No plan", value: "none" }], predicate: (r, v) => (r.diet_type ?? "none") === v },
      { key: "fee", label: "Fee status", options: Object.entries(FEE_LABEL).map(([value, label]) => ({ label, value })), predicate: (r, v) => r.fee_status === v },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows],
  );
  const columns: DataTableColumn<HostelResident>[] = [
    { key: "name", header: "Resident", render: (r) => r.name ?? "—" },
    { key: "block_name", header: "Block" },
    { key: "floor", header: "Floor", render: (r) => r.floor || "—" },
    { key: "room", header: "Room · bed", render: (r) => `${r.room_number} · ${r.bed_code ?? "—"}`, searchValue: (r) => `${r.room_number} ${r.bed_code ?? ""}` },
    { key: "diet", header: "Meal plan", render: (r) => (r.diet_type ? readable(r.diet_type) : "No plan"), searchValue: (r) => r.diet_type ?? "" },
    { key: "fee", header: "Hostel fee", render: (r) => <PermissionGate permission="hostel.feestatus.badge"><FeeBadge status={r.fee_status} /></PermissionGate>, searchValue: (r) => r.fee_status },
  ];
  return (
    <DataTable<HostelResident>
      columns={columns}
      rows={rows}
      rowKey={(r) => r.member_id}
      loading={loading}
      filters={filters}
      searchKeys={["name", "block_name", "room", "diet", "fee"]}
      searchPlaceholder="Search residents…"
      exportCsv={{ filename: "hostel-residents" }}
      onRowClick={onOpen}
      emptyTitle="No residents"
      emptyDescription="Students appear here once they are allocated a bed."
      pageSize={15}
    />
  );
}
