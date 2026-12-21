import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusOps } from "@/api/campus-admin-ops";
import type { GradingBand } from "@/types/campus-admin";
import { TextInput, notify } from "../shared/kit";

type Row = { grade: string; min_pct: string; max_pct: string; grade_point: string; is_pass: boolean };
const toRow = (b: GradingBand): Row => ({ grade: b.grade, min_pct: String(b.min_pct), max_pct: String(b.max_pct), grade_point: String(b.grade_point), is_pass: b.is_pass });
const BLANK: Row = { grade: "", min_pct: "0", max_pct: "0", grade_point: "0", is_pass: true };

/** The grading scale every result is worked out from. Saving replaces it; published results keep the grades they were given. */
export function GradingTab({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["desk-grading", institutionId], queryFn: () => campusOps.grading(institutionId) });
  const [rows, setRows] = React.useState<Row[]>([]);
  React.useEffect(() => { if (query.data) setRows(query.data.map(toRow)); }, [query.data]);
  const save = useMutation({
    mutationFn: () => campusOps.saveGrading(institutionId, rows.map((r) => ({ grade: r.grade.trim(), min_pct: Number(r.min_pct), max_pct: Number(r.max_pct), grade_point: Number(r.grade_point), is_pass: r.is_pass }))),
    onSuccess: () => { notify.ok("Grading scale saved"); void qc.invalidateQueries({ queryKey: ["desk-grading", institutionId] }); },
    onError: notify.fail,
  });
  if (query.isError) return <CampusOsError message="The grading scale could not be loaded." retry={() => void query.refetch()} />;
  const set = (i: number, patch: Partial<Row>) => setRows((all) => all.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const valid = rows.length > 0 && rows.every((r) => r.grade.trim() && Number(r.min_pct) <= Number(r.max_pct));
  return (
    <div className="max-w-3xl space-y-3">
      <table className="w-full text-sm" aria-label="Grading scale">
        <thead><tr className="text-left text-xs text-ink-500"><th className="py-1">Grade</th><th>From %</th><th>To %</th><th>Grade point</th><th>Pass</th><th /></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="align-middle">
              <td className="pr-2"><TextInput aria-label={`Grade ${i + 1}`} value={r.grade} onChange={(e) => set(i, { grade: e.target.value })} /></td>
              <td className="pr-2"><TextInput aria-label={`From ${i + 1}`} className="tabular-nums" type="number" value={r.min_pct} onChange={(e) => set(i, { min_pct: e.target.value })} /></td>
              <td className="pr-2"><TextInput aria-label={`To ${i + 1}`} className="tabular-nums" type="number" value={r.max_pct} onChange={(e) => set(i, { max_pct: e.target.value })} /></td>
              <td className="pr-2"><TextInput aria-label={`Point ${i + 1}`} className="tabular-nums" type="number" value={r.grade_point} onChange={(e) => set(i, { grade_point: e.target.value })} /></td>
              <td><input type="checkbox" aria-label={`Pass ${i + 1}`} checked={r.is_pass} onChange={(e) => set(i, { is_pass: e.target.checked })} /></td>
              <td><Button size="sm" variant="outline" onClick={() => setRows((all) => all.filter((_, n) => n !== i))}>Remove</Button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && !query.isLoading ? <p className="text-sm text-ink-500">No grading scale yet. Results cannot be published until one is set.</p> : null}
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => setRows((all) => [...all, BLANK])}>Add grade</Button>
        <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save grading scale"}</Button>
      </div>
    </div>
  );
}
