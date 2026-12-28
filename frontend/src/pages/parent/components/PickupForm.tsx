/** Add a pickup person. Only the last four characters of the ID are collected. */
import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import type { ParentChild, PickupPerson } from "@/types/parent";

const EMPTY = { full_name: "", relation: "", phone: "", id_proof_type: "AADHAAR" as PickupPerson["id_proof_type"], id_proof_last4: "" };
const FIELD = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2";

export function PickupForm({ child, open, onClose, onSaved }: { child: ParentChild; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const add = useMutation({
    mutationFn: () => parentService.addPickupPerson(child.student_id, { ...form, photo_url: null }, child.institution_id),
    onSuccess: () => { setForm(EMPTY); onSaved(); onClose(); },
  });
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const submit = (e: FormEvent) => { e.preventDefault(); add.mutate(); };
  return (
    <GlassDialog open={open} onOpenChange={(o) => { if (!o && !add.isPending) onClose(); }} title="Add pickup person">
      <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
        <label className="block">Name<input required minLength={2} maxLength={120} value={form.full_name} onChange={set("full_name")} className={FIELD} /></label>
        <label className="block">Relation<input required minLength={2} maxLength={60} value={form.relation} onChange={set("relation")} className={FIELD} /></label>
        <label className="block">Phone<input required pattern="\+?[0-9 \-]{7,19}" value={form.phone} onChange={set("phone")} className={FIELD} /></label>
        <label className="block">ID Proof Type
          <select value={form.id_proof_type} onChange={set("id_proof_type")} className={FIELD}>
            <option value="AADHAAR">Aadhaar</option>
            <option value="DRIVING_LICENCE">Driving licence</option>
            <option value="PASSPORT">Passport</option>
            <option value="VOTER_ID">Voter ID</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="block">Last 4 characters of the ID<input required pattern="[A-Za-z0-9]{4}" maxLength={4} value={form.id_proof_last4} onChange={set("id_proof_last4")} className={FIELD} /></label>
        {add.isError && <p role="alert" className="text-red-600">{errorMessage(add.error, "Could not add this person.")}</p>}
        <div className="flex justify-end"><Button type="submit" disabled={add.isPending}>Add</Button></div>
      </form>
    </GlassDialog>
  );
}
