import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { ReevalRow } from "@/types/campus-academics";
import { Field, TextInput, notify } from "../shared/kit";

export function ReevalTab({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [rejecting, setRejecting] = React.useState<ReevalRow | null>(null);
  const [remark, setRemark] = React.useState("");
  const query = useQuery({ queryKey: ["desk-reevals", institutionId], queryFn: () => campusAcademics.reevals(institutionId) });
  const done = () => { setRejecting(null); setRemark(""); void qc.invalidateQueries({ queryKey: ["desk-reevals", institutionId] }); };
  const finalize = useMutation({
    mutationFn: ({ id, reject, note }: { id: number; reject?: boolean; note?: string }) => campusAcademics.finalizeReeval(institutionId, id, { reject, remark: note }),
    onSuccess: (r) => { notify.ok(r.result ? `Transcript updated: SGPA ${r.result.before?.[0] ?? "—"} → ${r.result.after[0]}` : "Decision recorded"); done(); },
    onError: notify.fail,
  });
  const columns: DataTableColumn<ReevalRow>[] = [
    { key: "student", header: "Student" }, { key: "subject", header: "Subject" }, { key: "exam", header: "Exam" },
    { key: "marks", header: "Original → Revised", searchValue: () => "", render: (r) => <span className="tabular-nums">{r.original_marks ?? "—"} → <b>{r.revised_marks ?? "—"}</b>{r.max_marks ? ` / ${r.max_marks}` : ""}</span> },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.finalized ? "approved" : r.can_finalize ? "pending" : "open"} label={r.finalized ? "Finalized" : r.can_finalize ? "Ready to finalize" : r.status.toLowerCase()} /> },
    { key: "actions", header: "", searchValue: () => "", render: (r) => r.can_finalize && !r.finalized ? (
      <PermissionGate permission="exams.reevaluation.manage"><span className="flex gap-1">
        <Button size="sm" disabled={finalize.isPending} onClick={(e) => { e.stopPropagation(); finalize.mutate({ id: r.id }); }}>Finalize score</Button>
        <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setRejecting(r); }}>Reject revision</Button>
      </span></PermissionGate>
    ) : null },
  ];
  if (query.isError) return <CampusOsError message="Re-evaluation cases could not be loaded." retry={() => void query.refetch()} />;
  return (
    <>
      <DataTable<ReevalRow> columns={columns} rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => r.id} searchKeys={["student", "subject", "exam"]} searchPlaceholder="Search cases…" emptyTitle="No re-evaluation cases" emptyDescription="Cases appear when students request one and the teacher has evaluated it." />
      <GlassDialog open={rejecting !== null} onOpenChange={(o) => !o && setRejecting(null)} title="Reject the revision" description="The student's original mark stays on the transcript."
        actions={<><Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button><Button disabled={remark.trim().length < 3 || finalize.isPending} onClick={() => finalize.mutate({ id: rejecting!.id, reject: true, note: remark.trim() })}>Reject revision</Button></>}>
        <Field label="Remark"><TextInput value={remark} onChange={(e) => setRemark(e.target.value)} /></Field>
      </GlassDialog>
    </>
  );
}
