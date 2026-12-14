import { useMemo } from "react";
import type { HostelBlock, HostelComplaint } from "@/api/campus-hostel";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/shared/DataTable";
import { formatDate, formatTime } from "@/components/institutions/CampusOsPrimitives";
import { CATEGORY_LABEL, PRIORITIES, PRIORITY_LABEL, STATUS_LABEL } from "../complaint-helpers";
import { PriorityBadge, TicketStatus } from "./ComplaintBadges";

const due = (iso: string) => `${formatDate(iso)} ${formatTime(iso)}`;

/** Filters: block, category (every category, old ones too), priority, status, and SLA breach. Filtering is in the browser over the full list. */
export function ComplaintTable({ rows, blocks, loading, onOpen }: { rows: readonly HostelComplaint[]; blocks: readonly HostelBlock[]; loading: boolean; onOpen: (c: HostelComplaint) => void }) {
  const filters = useMemo<DataTableFilter<HostelComplaint>[]>(
    () => [
      { key: "block", label: "Block", options: [...blocks.map((b) => ({ label: b.name, value: String(b.id) })), { label: "No block", value: "none" }], predicate: (c, v) => (c.block_id === null ? v === "none" : String(c.block_id) === v) },
      { key: "category", label: "Category", options: Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ label, value })), predicate: (c, v) => c.category === v },
      { key: "priority", label: "Priority", options: PRIORITIES.map((p) => ({ label: PRIORITY_LABEL[p], value: p })), predicate: (c, v) => c.priority === v },
      { key: "status", label: "Status", options: [...Object.entries(STATUS_LABEL).map(([value, label]) => ({ label, value })), { label: "SLA breached", value: "breached" }], predicate: (c, v) => (v === "breached" ? c.sla_breached : c.status === v) },
    ],
    [blocks],
  );
  const columns: DataTableColumn<HostelComplaint>[] = [
    { key: "title", header: "Ticket", render: (c) => <span className="font-medium">{c.title}</span> },
    { key: "category", header: "Category", render: (c) => CATEGORY_LABEL[c.category], searchValue: (c) => CATEGORY_LABEL[c.category] },
    { key: "place", header: "Where", render: (c) => (c.room_number ? `${c.block_name ?? ""} · ${c.room_number}` : "—"), searchValue: (c) => `${c.block_name ?? ""} ${c.room_number ?? ""}` },
    { key: "priority", header: "Priority", render: (c) => <PriorityBadge priority={c.priority} />, searchValue: (c) => c.priority },
    { key: "status", header: "Status", render: (c) => <TicketStatus complaint={c} />, searchValue: (c) => c.status },
    { key: "assigned", header: "Assigned to", render: (c) => c.assigned_to_name ?? "—", searchValue: (c) => c.assigned_to_name ?? "" },
    { key: "sla", header: "SLA due", render: (c) => due(c.sla_due_at), searchValue: (c) => c.sla_due_at },
  ];
  return (
    <DataTable<HostelComplaint> columns={columns} rows={rows} rowKey={(c) => c.id} loading={loading} filters={filters} searchKeys={["title", "category", "place", "assigned"]} searchPlaceholder="Search tickets…" exportCsv={{ filename: "hostel-complaints" }} onRowClick={onOpen} emptyTitle="No complaints" emptyDescription="Nothing matches these filters." pageSize={15} />
  );
}
