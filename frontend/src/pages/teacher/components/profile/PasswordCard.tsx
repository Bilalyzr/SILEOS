/** Change password card. */
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Field } from "../courses/Fields";
import { changePassword } from "./profile-api";
import { validatePassword, type PasswordForm } from "./profile-helpers";

const BLANK: PasswordForm = { current: "", next: "", confirm: "" };

export function PasswordCard() {
  const [form, setForm] = useState(BLANK);
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState(false);
  const errors = validatePassword(form);
  const save = useMutation({
    mutationFn: () => changePassword(form.current, form.next),
    onSuccess: () => { setDone(true); setForm(BLANK); setTouched(false); },
  });
  const set = (k: keyof PasswordForm, v: string) => { setDone(false); setForm((f) => ({ ...f, [k]: v })); };
  return (
    <form className="space-y-3 rounded-xl border border-ink-900/10 bg-white p-5" noValidate
      onSubmit={(e) => { e.preventDefault(); setTouched(true); if (!Object.keys(errors).length) save.mutate(); }}>
      <h2 className="text-base font-semibold text-ink-900">Change password</h2>
      <Field label="Current password" error={touched ? errors.current : ""}><Input type="password" autoComplete="current-password" value={form.current} onChange={(e) => set("current", e.target.value)} /></Field>
      <Field label="New password" hint="At least 8 characters with upper, lower case and a number." error={touched ? errors.next : ""}><Input type="password" autoComplete="new-password" value={form.next} onChange={(e) => set("next", e.target.value)} /></Field>
      <Field label="Confirm new password" error={touched ? errors.confirm : ""}><Input type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => set("confirm", e.target.value)} /></Field>
      {save.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(save.error, "Could not change your password.")}</p> : null}
      {done ? <p role="status" className="text-sm text-emerald-700">Password changed.</p> : null}
      <Button type="submit" disabled={save.isPending}>{save.isPending ? "Updating…" : "Update password"}</Button>
    </form>
  );
}
