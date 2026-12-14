import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type DietType } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { DIETS, DIET_LABEL } from "../mess-helpers";

/** Set one diet (and optionally one note) for every selected resident, in one request. All or nothing. */
export function PlanBulkBar({ iid, selected, onDone, onClear }: { iid: number; selected: readonly number[]; onDone: () => void; onClear: () => void }) {
  const [diet, setDiet] = useState<DietType>("veg");
  const [note, setNote] = useState("");
  const [keepNotes, setKeepNotes] = useState(true);
  const [error, setError] = useState("");
  const apply = useMutation({
    mutationFn: () => hostelApi.bulkMealPlans(iid, { member_ids: [...selected], diet_type: diet, note: keepNotes ? undefined : note.trim() }),
    onSuccess: (rows) => { toast.success(`${rows.length} meal plan${rows.length === 1 ? "" : "s"} updated`); setError(""); onDone(); },
    onError: (cause) => setError(errorMessage(cause, "The plans could not be updated.")),
  });
  return (
    <div className="space-y-2 rounded-lg border border-ink-900/15 bg-ink-900/5 p-3" role="group" aria-label="Bulk update">
      {error && <p role="alert" className="campus-error">{error}</p>}
      <div className="flex flex-wrap items-end gap-3">
        <p className="text-sm font-medium"><span className="tabular-nums">{selected.length}</span> selected</p>
        <label className="campus-form">Diet
          <select className="campus-select" value={diet} onChange={(e) => setDiet(e.target.value as DietType)}>{DIETS.map((d) => <option key={d} value={d}>{DIET_LABEL[d]}</option>)}</select>
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={keepNotes} onChange={(e) => setKeepNotes(e.target.checked)} /> Keep each resident's note</label>
        {!keepNotes && <label className="campus-form">Allergy / dietary note (comma separated)<input className="campus-select w-64" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Peanut allergy, no onion" /></label>}
        <Button disabled={apply.isPending} onClick={() => apply.mutate()}>{apply.isPending ? "Updating…" : "Apply to selected"}</Button>
        <Button variant="outline" onClick={onClear}>Clear</Button>
      </div>
    </div>
  );
}
