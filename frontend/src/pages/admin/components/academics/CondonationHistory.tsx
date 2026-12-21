import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { CondonationRow } from "@/types/campus-academics";
import { notify } from "../shared/kit";

export function CondonationHistory({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["desk-condonations", institutionId], queryFn: () => campusAcademics.condonations(institutionId) });
  const revoke = useMutation({
    mutationFn: (id: number) => campusAcademics.revokeCondonation(institutionId, id),
    onSuccess: () => { notify.ok("Condonation revoked"); for (const k of ["desk-condonations", "desk-attendance"]) void qc.invalidateQueries({ queryKey: [k, institutionId] }); },
    onError: notify.fail,
  });
  const columns: DataTableColumn<CondonationRow>[] = [
    { key: "student", header: "Student" }, { key: "cycle", header: "Exam cycle" },
    { key: "attendance_pct", header: "Attendance", render: (r) => <span className="tabular-nums">{r.attendance_pct}%</span> },
    { key: "reason", header: "Reason" }, { key: "approved_by", header: "Approved by" },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status === "ACTIVE" ? "active" : "cancelled"} label={r.status.toLowerCase()} /> },
    { key: "actions", header: "", searchValue: () => "", render: (r) => r.status === "ACTIVE" ? <PermissionGate permission="academics.attendance.mark"><Button size="sm" variant="outline" disabled={revoke.isPending} onClick={() => revoke.mutate(r.id)}>Revoke</Button></PermissionGate> : null },
  ];
  if (query.isError) return <CampusOsError message="Condonation history could not be loaded." retry={() => void query.refetch()} />;
  return <DataTable<CondonationRow> columns={columns} rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => r.id} searchKeys={["student", "cycle", "reason"]} searchPlaceholder="Search history…" emptyTitle="No condonations yet" emptyDescription="Granted condonations are logged here." />;
}
