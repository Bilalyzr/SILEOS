import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusOps } from "@/api/campus-admin-ops";
import { Field, TextInput, notify } from "../shared/kit";
import { settingsKey, useSettings } from "./useSettings";

const KEYS = ["name", "code", "address", "contact_phone", "contact_email", "logo_url"] as const;
type Form = Record<(typeof KEYS)[number], string>;

export function InstitutionTab({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const query = useSettings(institutionId);
  const [form, setForm] = React.useState<Form | null>(null);
  React.useEffect(() => { if (query.data) setForm(Object.fromEntries(KEYS.map((k) => [k, query.data.institution[k] ?? ""])) as Form); }, [query.data]);
  const save = useMutation({
    mutationFn: () => campusOps.saveInstitution(institutionId, form as Form),
    onSuccess: () => { notify.ok("Institution profile saved"); void qc.invalidateQueries({ queryKey: settingsKey(institutionId) }); },
    onError: notify.fail,
  });
  if (query.isError) return <CampusOsError message="Settings could not be loaded." retry={() => void query.refetch()} />;
  if (!form) return <p className="text-sm text-ink-500">Loading…</p>;
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <form className="grid max-w-3xl gap-4 md:grid-cols-[1fr_9rem]" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} aria-label="Institution profile">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Institution name"><TextInput value={form.name} onChange={set("name")} /></Field>
        <Field label="Code"><TextInput value={form.code} onChange={set("code")} /></Field>
        <div className="md:col-span-2"><Field label="Address"><TextInput value={form.address} onChange={set("address")} /></Field></div>
        <Field label="Contact phone"><TextInput value={form.contact_phone} onChange={set("contact_phone")} /></Field>
        <Field label="Contact email"><TextInput type="email" value={form.contact_email} onChange={set("contact_email")} /></Field>
        <div className="md:col-span-2"><Field label="Logo URL" hint="A web address; the preview is on the right."><TextInput placeholder="https://…" value={form.logo_url} onChange={set("logo_url")} /></Field></div>
        <div className="md:col-span-2"><Button type="submit" disabled={form.name.trim().length < 2 || save.isPending}>{save.isPending ? "Saving…" : "Save profile"}</Button></div>
      </div>
      <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-xl border border-dashed border-ink-900/20 bg-limestone-100 text-xs text-ink-500" aria-label="Logo preview">
        {form.logo_url ? <img src={form.logo_url} alt="Institution logo" className="max-h-full max-w-full object-contain" /> : "No logo"}
      </div>
    </form>
  );
}
