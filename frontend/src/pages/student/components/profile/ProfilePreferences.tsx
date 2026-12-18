import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "@/api/axios";
import { Button } from "@/components/ui/button";
import type { ProfileEdit, ProfileRecord } from "./profile-types";

const errorMessage = (e: unknown): string =>
  (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not save your changes. Try again.";

const field = "mt-1 w-full rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm";

/** The only fields a student edits: contact details and notification preferences. */
export function ProfilePreferences({ iid, p }: { iid: number; p: ProfileRecord }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<ProfileEdit>({
    phone: p.phone, address: p.address, emergency_contact: p.emergency_contact,
    notify_email: p.notify_email, notify_sms: p.notify_sms, notify_push: p.notify_push,
  });
  const save = useMutation({
    mutationFn: async () => (await api.put(`/institutions/${iid}/student/profile`, form)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["student-profile", iid] }),
  });
  const toggle = (key: "notify_email" | "notify_sms" | "notify_push", label: string) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />{label}</label>
  );
  return (
    <section className="min-w-0 rounded-xl border border-ink-900/10 bg-white p-5">
      <h3 className="mb-3 text-sm font-semibold text-ink-900">Contact and notifications</h3>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm">Phone<input className={field} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
        <label className="text-sm">Emergency contact<input className={field} value={form.emergency_contact} onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })} /></label>
        <label className="text-sm md:col-span-2">Address<textarea className={field} rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
      </div>
      <div className="mt-3 flex flex-wrap gap-4">{toggle("notify_email", "Email")}{toggle("notify_sms", "SMS")}{toggle("notify_push", "Push")}</div>
      {save.isError ? <p role="alert" className="mt-2 text-sm text-rose-700">{errorMessage(save.error)}</p> : null}
      {save.isSuccess ? <p className="mt-2 text-sm text-emerald-700">Saved.</p> : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</Button>
        <Link to="/settings" className="text-sm text-copper-550 underline">Change password</Link>
      </div>
    </section>
  );
}
