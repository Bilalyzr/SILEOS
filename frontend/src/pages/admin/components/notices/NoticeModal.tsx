import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusOps } from "@/api/campus-admin-ops";
import { Field, NativeSelect, TextInput, notify } from "../shared/kit";
import { AudiencePicker, type AudienceMode } from "./AudiencePicker";

const CATEGORIES = ["GENERAL", "ACADEMIC", "EXAM", "FINANCE", "HOSTEL", "TRANSPORT"].map((c) => ({ value: c, label: c[0] + c.slice(1).toLowerCase() }));
const PRIORITIES = [{ value: "NORMAL", label: "Normal" }, { value: "IMPORTANT", label: "Important" }, { value: "URGENT", label: "Urgent" }];
const BLANK = { title: "", body: "", category: "GENERAL", priority: "NORMAL", expires: "", attachment: "" };

export function NoticeModal({ institutionId, open, onClose }: { institutionId: number; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  const [mode, setMode] = React.useState<AudienceMode>("all");
  const [roles, setRoles] = React.useState<string[]>([]);
  const [batches, setBatches] = React.useState<string[]>([]);
  React.useEffect(() => { if (open) { setForm(BLANK); setMode("all"); setRoles([]); setBatches([]); } }, [open]);
  const publish = useMutation({
    mutationFn: () => campusOps.publishNotice(institutionId, {
      title: form.title.trim(), body: form.body.trim(), category: form.category, priority: form.priority,
      target_roles: mode === "roles" ? roles : [], target_batch_ids: mode === "batches" ? batches.map(Number) : [],
      expires_at: form.expires ? new Date(`${form.expires}T23:59:59`).toISOString() : null, attachment_url: form.attachment.trim() || null,
    }),
    onSuccess: () => { notify.ok("Notice published"); void qc.invalidateQueries({ queryKey: ["desk-notices", institutionId] }); onClose(); },
    onError: notify.fail,
  });
  const empty = (mode === "roles" && roles.length === 0) || (mode === "batches" && batches.length === 0);
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Publish notice" size="lg"
      actions={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.title.trim() || !form.body.trim() || empty || publish.isPending} onClick={() => publish.mutate()}>{publish.isPending ? "Publishing…" : "Publish"}</Button></>}>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2"><Field label="Title"><TextInput value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field></div>
        <div className="md:col-span-2"><Field label="Message"><textarea className="min-h-[96px] w-full rounded-md border border-ink-900/15 bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-copper-500" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field></div>
        <Field label="Category"><NativeSelect value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={CATEGORIES} /></Field>
        <Field label="Priority"><NativeSelect value={form.priority} onChange={(v) => setForm({ ...form, priority: v })} options={PRIORITIES} /></Field>
        <Field label="Expires on" hint="Leave empty to keep it up"><TextInput type="date" value={form.expires} onChange={(e) => setForm({ ...form, expires: e.target.value })} /></Field>
        <Field label="Attachment URL"><TextInput placeholder="https://…" value={form.attachment} onChange={(e) => setForm({ ...form, attachment: e.target.value })} /></Field>
        <div className="md:col-span-2"><AudiencePicker institutionId={institutionId} mode={mode} onMode={setMode} roles={roles} onRoles={setRoles} batches={batches} onBatches={setBatches} /></div>
      </div>
    </GlassDialog>
  );
}
