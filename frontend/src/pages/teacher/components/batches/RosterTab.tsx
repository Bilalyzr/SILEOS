/** Tab 1 — Batches & Roster: batch switcher pills and the searchable student table. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Badge } from "@/components/ui/badge";
import { CampusOsEmpty, CampusOsError, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { batchKeys, fetchRoster } from "./batches-api";
import { fmtNum, fmtPct } from "./batches-helpers";
import type { RosterStudent, TeacherBatch } from "./batches-types";
import { StudentDrawer } from "./StudentDrawer";

export function RosterTab({ iid, batches }: { iid: number; batches: readonly TeacherBatch[] }) {
  const [pick, setPick] = useState<number | null>(null);
  const [student, setStudent] = useState<RosterStudent | null>(null);
  const batchId = batches.find((b) => b.id === pick)?.id ?? batches[0]?.id ?? 0;
  const roster = useQuery({ queryKey: batchKeys.roster(iid, batchId), queryFn: () => fetchRoster(iid, batchId), enabled: batchId > 0 });

  if (batches.length === 0) return <CampusOsEmpty title="No batches assigned" description="Batches appear here once you are assigned to teach one." />;

  const columns: DataTableColumn<RosterStudent>[] = [
    { key: "roll_number", header: "Roll No", className: "w-28 tabular-nums" },
    { key: "name", header: "Name", render: (s) => <span className="font-medium text-ink-900">{s.name}</span> },
    { key: "attendance_pct", header: "Attendance %", className: "w-32 tabular-nums", searchValue: () => "", render: (s) => fmtPct(s.attendance_pct) },
    { key: "latest_score", header: "Latest Score", className: "w-32 tabular-nums", searchValue: () => "", render: (s) => fmtNum(s.latest_score) },
    {
      key: "at_risk", header: "At-Risk", className: "w-28", searchValue: () => "",
      render: (s) => (s.at_risk ? <span title={s.risk_reasons.join("; ")}><Badge variant="danger" size="sm">At risk</Badge></span> : <span className="text-ink-400">—</span>),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Assigned batches">
        {batches.map((b) => (
          <button key={b.id} type="button" aria-pressed={b.id === batchId} onClick={() => setPick(b.id)}
            className={`rounded-pill px-3 py-1.5 text-sm font-medium ${b.id === batchId ? "bg-copper-500 text-white" : "border border-ink-900/15 bg-white text-ink-800 hover:bg-limestone-100"}`}>
            {b.name} <span className="tabular-nums opacity-80">({b.student_count})</span>
            {b.is_mentor ? <span className="ml-1.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800" title={`You mentor ${b.mentee_count ?? 0} student(s) here`}>Mentor · {b.mentee_count ?? 0}</span> : null}
          </button>
        ))}
      </div>
      {roster.isError ? <CampusOsError message={errorMessage(roster.error, "The roster could not be loaded.")} retry={() => void roster.refetch()} /> : (
        <DataTable<RosterStudent> rows={roster.data ?? []} rowKey={(s) => s.member_id} columns={columns} loading={roster.isLoading}
          searchKeys={["roll_number", "name"]} searchPlaceholder="Search by name or roll no…" onRowClick={setStudent}
          emptyTitle="No students in this batch" emptyDescription="Students enrolled in this batch will be listed here." />
      )}
      <StudentDrawer iid={iid} student={student} onClose={() => setStudent(null)} />
    </div>
  );
}
