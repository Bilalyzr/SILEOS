import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { campusOps } from "@/api/campus-admin-ops";
import type { AdminProfile } from "@/types/campus-ops";
import { Field, TextInput, notify } from "../shared/kit";
import { profileKey } from "./profileKey";

export function PersonalDetailsCard({ institutionId, p }: { institutionId: number; p: AdminProfile }) {
  const qc = useQueryClient();
  const [name, setName] = React.useState(p.name);
  const [phone, setPhone] = React.useState(p.phone);
  React.useEffect(() => { setName(p.name); setPhone(p.phone); }, [p.name, p.phone]);
  const save = useMutation({
    mutationFn: () => campusOps.saveProfile(institutionId, p.superadmin ? { display_name: name.trim() } : { display_name: name.trim(), phone: phone.trim() }),
    onSuccess: (data) => { notify.ok("Profile updated"); qc.setQueryData(profileKey(institutionId), data); },
    onError: notify.fail,
  });
  return (
    <form className="space-y-3 rounded-xl border border-ink-900/10 bg-white p-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} aria-label="Personal details">
      <h2 className="text-base font-semibold text-ink-900">Personal details</h2>
      <Field label="Full name"><TextInput value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Email" hint="Your sign-in. Ask the platform owner to change it."><TextInput value={p.email} readOnly /></Field>
      {p.superadmin ? null : <Field label="Phone"><TextInput value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>}
      <Button type="submit" disabled={name.trim().length < 2 || save.isPending}>{save.isPending ? "Saving…" : "Save details"}</Button>
    </form>
  );
}
