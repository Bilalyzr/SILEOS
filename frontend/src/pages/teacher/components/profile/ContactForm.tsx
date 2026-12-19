/** Editable phone and office hours. */
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Field } from "../courses/Fields";
import { keys, patchProfile } from "./profile-api";
import { validatePhone } from "./profile-helpers";
import type { TeacherProfileData } from "./profile-types";

export function ContactForm({ iid, p }: { iid: number; p: TeacherProfileData }) {
  const client = useQueryClient();
  const [phone, setPhone] = useState(p.phone ?? "");
  const [hours, setHours] = useState(p.office_hours ?? "");
  const [saved, setSaved] = useState(false);
  useEffect(() => { setPhone(p.phone ?? ""); setHours(p.office_hours ?? ""); }, [p.phone, p.office_hours]);
  const error = validatePhone(phone);
  const save = useMutation({
    mutationFn: () => patchProfile(iid, { phone: phone.trim(), office_hours: hours.trim() }),
    onSuccess: (data) => { setSaved(true); client.setQueryData(keys.profile(iid), data); },
  });
  return (
    <form className="space-y-3 rounded-xl border border-ink-900/10 bg-white p-5" noValidate
      onSubmit={(e) => { e.preventDefault(); setSaved(false); if (!error) save.mutate(); }}>
      <h2 className="text-base font-semibold text-ink-900">Contact &amp; office hours</h2>
      <Field label="Phone" error={error}><Input value={phone} inputMode="tel" onChange={(e) => { setPhone(e.target.value); setSaved(false); }} /></Field>
      <Field label="Office hours" hint="For example Mon–Thu 14:00–16:00, Block C 204."><Input value={hours} maxLength={200} onChange={(e) => { setHours(e.target.value); setSaved(false); }} /></Field>
      {save.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(save.error, "Could not save your details.")}</p> : null}
      {saved ? <p role="status" className="text-sm text-emerald-700">Details saved.</p> : null}
      <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save details"}</Button>
    </form>
  );
}
