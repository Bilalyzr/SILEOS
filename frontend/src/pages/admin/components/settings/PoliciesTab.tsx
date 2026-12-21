import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusOps } from "@/api/campus-admin-ops";
import { Field, TextInput, notify } from "../shared/kit";
import { settingsKey, useSettings } from "./useSettings";

/** The attendance threshold and the high-value expense limit belong to the active academic year. */
export function PoliciesTab({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const query = useSettings(institutionId);
  const [pct, setPct] = React.useState("");
  const [limit, setLimit] = React.useState("");
  const p = query.data?.policies;
  React.useEffect(() => { if (p) { setPct(String(p.min_attendance_pct)); setLimit(String(p.approval_expense_limit)); } }, [p]);
  const save = useMutation({
    mutationFn: () => campusOps.savePolicies(institutionId, { min_attendance_pct: Number(pct), approval_expense_limit: Number(limit) }),
    onSuccess: () => { notify.ok("Policies saved. Hall tickets and approvals use them now"); void qc.invalidateQueries({ queryKey: settingsKey(institutionId) }); void qc.invalidateQueries({ queryKey: ["desk-approvals", institutionId] }); },
    onError: notify.fail,
  });
  if (query.isError) return <CampusOsError message="Policies could not be loaded." retry={() => void query.refetch()} />;
  if (!p) return <p className="text-sm text-ink-500">Loading…</p>;
  const bad = !(Number(pct) >= 0 && Number(pct) <= 100) || !(Number(limit) >= 0) || pct === "" || limit === "";
  return (
    <form className="max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} aria-label="Academic policies">
      <p className="text-sm text-ink-700">Active academic year: <b>{p.academic_year ? `${p.academic_year.label} (${p.academic_year.start_date} to ${p.academic_year.end_date})` : "none"}</b></p>
      {!p.editable ? <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">There is no active academic year, so these cannot be saved yet. The values shown are the defaults.</p> : null}
      <Field label="Default attendance threshold (%)" hint="Below this, a student is held back from the hall ticket unless condoned."><TextInput type="number" min={0} max={100} value={pct} onChange={(e) => setPct(e.target.value)} /></Field>
      <Field label="High-value expense approval threshold" hint="Expenses at or above this appear under High-Value Expenses on the Approvals desk."><TextInput type="number" min={0} value={limit} onChange={(e) => setLimit(e.target.value)} /></Field>
      <Button type="submit" disabled={!p.editable || bad || save.isPending}>{save.isPending ? "Saving…" : "Save policies"}</Button>
    </form>
  );
}
