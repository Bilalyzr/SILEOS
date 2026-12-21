import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { ImportResult } from "@/types/campus-admin";
import { notify } from "../shared/kit";
import { parseCsv, toStudents, type CsvStudent } from "./csv";

/** Choose a CSV, check every row on the server, and only a clean file can be imported. */
export function ImportModal({ institutionId, open, onClose }: { institutionId: number; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [rows, setRows] = React.useState<CsvStudent[]>([]);
  const [problem, setProblem] = React.useState("");
  const [report, setReport] = React.useState<ImportResult | null>(null);
  const reset = () => { setRows([]); setProblem(""); setReport(null); };
  const check = useMutation({ mutationFn: (r: CsvStudent[]) => campusAdmin.importStudents(institutionId, r, true), onSuccess: setReport, onError: notify.fail });
  const commit = useMutation({
    mutationFn: () => campusAdmin.importStudents(institutionId, rows, false),
    onSuccess: (r) => { setReport(r); notify.ok(`${r.created.length} students imported`); void qc.invalidateQueries({ queryKey: ["desk-students", institutionId] }); },
    onError: notify.fail,
  });
  const onFile = async (file: File | undefined) => {
    reset();
    if (!file) return;
    const parsed = toStudents(parseCsv(await file.text()));
    if (parsed.error) return setProblem(parsed.error);
    if (parsed.rows.length > 500) return setProblem("Import up to 500 students at a time.");
    setRows(parsed.rows);
    check.mutate(parsed.rows);
  };
  const done = (report?.created.length ?? 0) > 0;
  const close = () => { reset(); onClose(); };
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && close()} title="Bulk import students" size="lg"
      description="Columns: name, email, batch (optional, a batch name or code). Every row is checked before anything is created."
      actions={done ? <Button onClick={close}>Done</Button> : <>
        <Button variant="outline" onClick={close}>Cancel</Button>
        <Button disabled={!report || report.invalid > 0 || report.valid === 0 || commit.isPending} onClick={() => commit.mutate()}>{commit.isPending ? "Importing…" : `Import ${report?.valid ?? 0} students`}</Button>
      </>}>
      <div className="space-y-3">
        {!done ? <input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={(e) => void onFile(e.target.files?.[0])} /> : null}
        {problem ? <p role="alert" className="text-sm text-red-700">{problem}</p> : null}
        {report && !done ? (
          <>
            <p className="text-sm"><b className="tabular-nums">{report.valid}</b> ready · <b className="tabular-nums text-red-700">{report.invalid}</b> with problems</p>
            <div className="max-h-64 overflow-auto rounded-lg border border-ink-900/10">
              <table className="w-full text-left text-sm"><thead className="bg-limestone-100 text-xs text-ink-600"><tr><th className="px-3 py-2">Row</th><th>Email</th><th>Check</th></tr></thead>
                <tbody>{report.report.map((r) => (
                  <tr key={r.row} className="border-t border-ink-900/10"><td className="px-3 py-1.5 tabular-nums">{r.row}</td><td>{r.email || "—"}</td><td className={r.ok ? "text-green-700" : "text-red-700"}>{r.ok ? "Ready" : r.problems.join(" ")}</td></tr>
                ))}</tbody></table>
            </div>
          </>
        ) : null}
        {done && report ? (
          <div className="space-y-2 text-sm">
            <p>{report.created.length} students created. Hand over each one-time password now; they are not shown again.</p>
            <ul className="max-h-60 overflow-auto rounded-lg border border-ink-900/10 p-2 font-mono text-xs">{report.created.map((c) => <li key={c.member_id}>{c.email} · {c.roll_no || "no batch"} · {c.temporary_password}</li>)}</ul>
          </div>
        ) : null}
      </div>
    </GlassDialog>
  );
}
