import { useState } from "react";
import type { RollAbsence, RollCallSummary, RollStatus } from "@/api/campus-hostel";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsPanel, formatDate } from "@/components/institutions/CampusOsPrimitives";
import { useAbsences, useResidents, useRollHistory } from "../hostel-queries";
import { daysAgo, SESSION_LABEL, STATUS_LABEL, todayLocal } from "../rollcall-helpers";
import { ResidentPicker } from "./ResidentPicker";

const n = (row: RollCallSummary, status: RollStatus) => row.counts[status] ?? 0;
const sessionColumns: DataTableColumn<RollCallSummary>[] = [
  { key: "call_date", header: "Date", render: (r) => formatDate(r.call_date), searchValue: (r) => r.call_date },
  { key: "block_name", header: "Block" },
  { key: "session_type", header: "Session", render: (r) => SESSION_LABEL[r.session_type], searchValue: (r) => SESSION_LABEL[r.session_type] },
  { key: "done", header: "Marked", render: (r) => <span className="tabular-nums">{r.marked}/{r.residents}</span>, searchValue: () => "" },
  { key: "present", header: "Present", render: (r) => <span className="tabular-nums">{n(r, "present")}</span>, searchValue: () => "" },
  { key: "absent", header: "Absent", render: (r) => <span className={`tabular-nums ${n(r, "absent") ? "font-semibold text-rose-700" : ""}`}>{n(r, "absent")}</span>, searchValue: () => "" },
  { key: "late", header: "Late", render: (r) => <span className="tabular-nums">{n(r, "late")}</span>, searchValue: () => "" },
  { key: "leave", header: "On leave", render: (r) => <span className="tabular-nums">{n(r, "on_leave")}</span>, searchValue: () => "" },
  { key: "locked", header: "Status", render: (r) => <StatusBadge status={r.locked ? "approved" : "pending"} label={r.locked ? "Locked" : "Open"} />, searchValue: (r) => (r.locked ? "locked" : "open") },
];
const absenceColumns: DataTableColumn<RollAbsence>[] = [
  { key: "call_date", header: "Date", render: (r) => formatDate(r.call_date), searchValue: (r) => r.call_date },
  { key: "student_name", header: "Resident", render: (r) => r.student_name ?? "—" },
  { key: "session_type", header: "Session", render: (r) => SESSION_LABEL[r.session_type], searchValue: (r) => SESSION_LABEL[r.session_type] },
  { key: "status", header: "Mark", render: (r) => STATUS_LABEL[r.status], searchValue: (r) => r.status },
  { key: "remarks", header: "Remark", render: (r) => r.remarks || "—" },
];

/** History tab: daily completion log for a date range, and absence/late marks for everyone or one resident. */
export function RollHistory({ iid }: { iid: number }) {
  const [from, setFrom] = useState(daysAgo(7));
  const [to, setTo] = useState(todayLocal());
  const [memberId, setMemberId] = useState<number | null>(null);
  const history = useRollHistory(iid, from, to);
  const absences = useAbsences(iid, from, to, memberId);
  const residents = useResidents(iid);
  return (
    <div className="space-y-6">
      <div className="campus-form-grid">
        <label className="campus-form">From<input className="campus-select" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
        <label className="campus-form">To<input className="campus-select" type="date" value={to} min={from} max={todayLocal()} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
      </div>
      <CampusOsPanel title="Daily completion log">
        <DataTable<RollCallSummary> columns={sessionColumns} rows={history.data ?? []} rowKey={(r) => r.id} loading={history.isLoading} searchKeys={["block_name", "session_type", "call_date"]} searchPlaceholder="Search sessions…" exportCsv={{ filename: "hostel-roll-call-log" }} emptyTitle="No roll calls in this range" pageSize={10} />
      </CampusOsPanel>
      <CampusOsPanel title="Absence and late history">
        <div className="mb-3 max-w-md"><ResidentPicker label="Resident (leave empty for everyone)" residents={residents.data ?? []} value={memberId} onChange={setMemberId} /></div>
        <DataTable<RollAbsence> columns={absenceColumns} rows={absences.data ?? []} rowKey={(r) => `${r.call_id}-${r.member_id}`} loading={absences.isLoading} searchKeys={["student_name", "remarks", "status"]} searchPlaceholder="Search absences…" exportCsv={{ filename: "hostel-absences" }} emptyTitle="No absences or late marks" pageSize={10} />
      </CampusOsPanel>
    </div>
  );
}
