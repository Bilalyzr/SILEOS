import type { HostelPass } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { formatDate, formatTime } from "@/components/institutions/CampusOsPrimitives";
import { KIND_LABEL } from "../pass-helpers";
import { PassActions } from "./PassActions";
import { PassStatusBadge } from "./PassStatusBadge";

const when = (iso: string | null) => (iso ? `${formatDate(iso)} ${formatTime(iso)}` : "—");

export function PassTable({ iid, rows, loading, emptyTitle, onOpen, onSlip, onChanged }: { iid: number; rows: readonly HostelPass[]; loading: boolean; emptyTitle: string; onOpen: (pass: HostelPass) => void; onSlip: (pass: HostelPass) => void; onChanged: () => void }) {
  const columns: DataTableColumn<HostelPass>[] = [
    { key: "student_name", header: "Student", render: (p) => p.student_name ?? "—" },
    { key: "kind", header: "Type", render: (p) => KIND_LABEL[p.kind], searchValue: (p) => KIND_LABEL[p.kind] },
    { key: "destination", header: "Destination", render: (p) => p.destination || "—" },
    { key: "leaves_at", header: "Leaves", render: (p) => when(p.leaves_at), searchValue: (p) => p.leaves_at },
    { key: "returns_at", header: "Back by", render: (p) => when(p.returns_at), searchValue: (p) => p.returns_at },
    { key: "actual", header: "Out / in", render: (p) => `${when(p.actual_out_at)} → ${when(p.actual_in_at)}`, searchValue: () => "" },
    { key: "status", header: "Status", render: (p) => <PassStatusBadge pass={p} />, searchValue: (p) => p.status },
    {
      key: "actions",
      header: "",
      searchValue: () => "",
      render: (p) => (
        <div className="flex justify-end gap-2">
          <PassActions iid={iid} pass={p} onChanged={onChanged} />
          {p.status !== "pending" && p.status !== "rejected" && <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onSlip(p); }}>Pass slip</Button>}
        </div>
      ),
    },
  ];
  return (
    <DataTable<HostelPass>
      columns={columns}
      rows={rows}
      rowKey={(p) => p.id}
      loading={loading}
      searchKeys={["student_name", "kind", "destination", "status"]}
      searchPlaceholder="Search passes…"
      exportCsv={{ filename: "hostel-gate-passes" }}
      onRowClick={onOpen}
      emptyTitle={emptyTitle}
      pageSize={15}
    />
  );
}
