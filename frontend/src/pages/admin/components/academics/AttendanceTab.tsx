import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { AttendanceRow } from "@/types/campus-academics";
import { NativeSelect, Section } from "../shared/kit";
import { CondonationHistory } from "./CondonationHistory";
import { CondonationModal } from "./CondonationModal";

export function AttendanceTab({ institutionId }: { institutionId: number }) {
  const [batch, setBatch] = React.useState("");
  const [dept, setDept] = React.useState("");
  const [granting, setGranting] = React.useState<{ id: number | null } | null>(null);
  const batches = useQuery({ queryKey: ["desk-batches", institutionId], queryFn: () => campusAcademics.batches(institutionId) });
  const departments = useQuery({ queryKey: ["desk-departments", institutionId], queryFn: () => campusAcademics.departments(institutionId) });
  const filter = { ...(batch ? { batch_id: Number(batch) } : {}), ...(dept ? { department_id: Number(dept) } : {}) };
  const monitor = useQuery({ queryKey: ["desk-attendance", institutionId, filter], queryFn: () => campusAcademics.attendance(institutionId, filter) });
  const m = monitor.data;
  const columns: DataTableColumn<AttendanceRow>[] = [
    { key: "roll_no", header: "Roll No", render: (r) => <span className="font-mono">{r.roll_no || "—"}</span> }, { key: "name", header: "Student" }, { key: "batch", header: "Batch" },
    { key: "pct", header: "Attendance", searchValue: () => "", render: (r) => <span className={`font-medium tabular-nums ${r.below ? "text-red-700" : ""}`}>{r.marked ? `${r.pct}%` : "No data"} <span className="font-normal text-ink-500">({r.attended}/{r.marked})</span></span> },
    { key: "state", header: "Status", searchValue: () => "", render: (r) => r.condoned ? <StatusBadge status="approved" label="Condoned" /> : r.below ? <StatusBadge status="overdue" label="Below threshold" /> : <StatusBadge status="active" label="OK" /> },
    { key: "actions", header: "", searchValue: () => "", render: (r) => r.below && !r.condoned ? <PermissionGate permission="academics.attendance.mark"><Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setGranting({ id: r.member_id }); }}>Grant condonation</Button></PermissionGate> : null },
  ];
  if (monitor.isError) return <CampusOsError message="The attendance monitor could not be loaded." retry={() => void monitor.refetch()} />;
  return (
    <div className="space-y-8">
      <Section title={m ? `Students below ${m.threshold}% (since ${m.since})` : "Attendance"} action={<PermissionGate permission="academics.attendance.mark"><Button size="sm" onClick={() => setGranting({ id: null })}>Grant Condonation</Button></PermissionGate>}>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div className="w-56"><NativeSelect value={batch} onChange={setBatch} placeholder="All batches" options={(batches.data ?? []).map((b) => ({ value: String(b.id), label: b.name }))} /></div>
          <div className="w-56"><NativeSelect value={dept} onChange={setDept} placeholder="All departments" options={(departments.data ?? []).map((d) => ({ value: String(d.id), label: d.name }))} /></div>
          {m ? <p className="text-sm text-ink-600"><b className="tabular-nums text-red-700" data-testid="below-count">{m.below}</b> of <b className="tabular-nums">{m.students}</b> below the threshold</p> : null}
        </div>
        <DataTable<AttendanceRow> columns={columns} rows={m?.rows ?? []} loading={monitor.isLoading} rowKey={(r) => r.member_id} searchKeys={["name", "roll_no", "batch"]} searchPlaceholder="Search students…" emptyTitle="No students" emptyDescription="Seat students in a batch to monitor attendance." />
      </Section>
      <Section title="Condonation history"><CondonationHistory institutionId={institutionId} /></Section>
      <CondonationModal institutionId={institutionId} studentId={granting?.id ?? null} open={granting !== null} onClose={() => setGranting(null)} />
    </div>
  );
}
