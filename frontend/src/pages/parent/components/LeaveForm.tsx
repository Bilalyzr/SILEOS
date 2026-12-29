/** "Submit Leave Application" dialog, sent for the child on screen. */
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import type { LeaveBody, ParentChild } from "@/types/parent";
import { childKey } from "../context/ParentChildContext";

const EMPTY = { leave_type: "MEDICAL" as LeaveBody["leave_type"], from_date: "", to_date: "", reason: "", attachment_url: "" };
const FIELD = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm";

export function LeaveForm({ child, open, onClose }: { child: ParentChild; open: boolean; onClose: () => void }) {
  const client = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const send = useMutation({
    mutationFn: async () => {
      const proof = file ? (await parentService.uploadLeaveProof(child.student_id, child.institution_id, file)).proof : form.attachment_url.trim();
      return parentService.applyLeave(child.student_id, child.institution_id, { ...form, attachment_url: proof || null });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["parent-child", childKey(child), "leaves"] });
      setForm(EMPTY);
      setFile(null);
      onClose();
    },
  });
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const submit = (e: FormEvent) => { e.preventDefault(); send.mutate(); };
  return (
    <GlassDialog open={open} onOpenChange={(o) => { if (!o && !send.isPending) onClose(); }} title={`Leave for ${child.name}`}>
      <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
        <label className="block">Type
          <select value={form.leave_type} onChange={set("leave_type")} className={FIELD}>
            <option value="MEDICAL">Medical</option>
            <option value="PERSONAL">Family</option>
            <option value="ON_DUTY_EVENT">Event</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">From<input type="date" required value={form.from_date} onChange={set("from_date")} className={FIELD} /></label>
          <label className="block">To<input type="date" required min={form.from_date} value={form.to_date} onChange={set("to_date")} className={FIELD} /></label>
        </div>
        <label className="block">Reason<textarea required minLength={5} maxLength={500} rows={3} value={form.reason} onChange={set("reason")} className={FIELD} /></label>
        <label className="block">Proof document (optional · PDF or photo, up to 5 MB)
          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={FIELD} />
        </label>
        <label className="block">Or a document link
          <input type="url" pattern="https://.*" placeholder="https://" maxLength={500} value={form.attachment_url} onChange={set("attachment_url")} className={FIELD} />
        </label>
        {send.isError && <p role="alert" className="text-red-600">{errorMessage(send.error, "Could not submit the application.")}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={send.isPending}>Cancel</Button>
          <Button type="submit" disabled={send.isPending}>{send.isPending ? "Sending…" : "Submit application"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
