/** The guardian's own details. Email and relation come from the campus and are read-only. */
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Button } from "@/components/ui/button";
import type { GuardianProfile, ParentChild } from "@/types/parent";
import { initials, Loaded } from "./parts";

const RELATION = { FATHER: "Father", MOTHER: "Mother", GUARDIAN: "Guardian" };
const FIELD = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:bg-slate-50 disabled:text-slate-500";

function Form({ saved }: { saved: GuardianProfile }) {
  const client = useQueryClient();
  const [form, setForm] = useState(saved);
  const save = useMutation({
    mutationFn: () => {
      const { email: _email, ...body } = form;
      return parentService.saveProfile(body);
    },
    onSuccess: (next) => client.setQueryData(["parent-profile"], next),
  });
  const set = (key: keyof GuardianProfile) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  return (
    <form onSubmit={submit} className="grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
      <label>Full Name<input required minLength={2} maxLength={120} value={form.full_name} onChange={set("full_name")} className={FIELD} /></label>
      <label>Email<input disabled value={form.email} className={FIELD} /></label>
      <label>Primary Phone<input required pattern="\+?[0-9 \-]{10,19}" value={form.phone} onChange={set("phone")} className={FIELD} /></label>
      <label>Alternate Phone<input pattern="\+?[0-9 \-]{7,19}" value={form.alternate_phone} onChange={set("alternate_phone")} className={FIELD} /></label>
      <label className="sm:col-span-2">Home Address<textarea maxLength={500} rows={2} value={form.address} onChange={set("address")} className={FIELD} /></label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={save.isPending}>Save details</Button>
        {save.isSuccess && <span role="status" className="text-emerald-700">Saved.</span>}
        {save.isError && <span role="alert" className="text-red-600">{errorMessage(save.error, "Could not save.")}</span>}
      </div>
    </form>
  );
}

export function GuardianProfileCard({ linked }: { linked: ParentChild[] }) {
  const query = useQuery({ queryKey: ["parent-profile"], queryFn: parentService.profile });
  const relations = [...new Set(linked.map((c) => RELATION[c.relation]).filter(Boolean))].join(", ");
  return (
    <section aria-label="Guardian profile" className="rounded-2xl border border-slate-200 bg-white p-4">
      <Loaded query={query}>
        {(saved) => (
          <>
            <div className="mb-3 flex items-center gap-3">
              <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full bg-orange-100 font-bold text-[#EA580C]">
                {initials(saved.full_name)}
              </span>
              <div>
                <h2 className="font-semibold text-[#0F172A]">{saved.full_name}</h2>
                <p className="text-xs text-slate-500">{relations || "Guardian"}</p>
              </div>
            </div>
            <Form saved={saved} />
          </>
        )}
      </Loaded>
    </section>
  );
}
