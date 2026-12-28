/** Start a conversation. The list holds only this child's own staff and desks. */
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import type { ParentChild } from "@/types/parent";
import { Loaded, useChildQuery } from "./parts";

const FIELD = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2";

function Form({ child, onDone }: { child: ParentChild; onDone: () => void }) {
  const client = useQueryClient();
  const people = useChildQuery(child, "contacts", parentService.contacts);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const send = useMutation({
    mutationFn: () => {
      const [role, id] = to.split(":");
      const person = people.data?.find((p) => p.role === role && p.user_id === Number(id));
      if (!person) throw new Error("Choose who to write to.");
      return parentService.startThread(child.student_id, { recipient_user_id: person.user_id, recipient_role: person.role, subject, body }, child.institution_id);
    },
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["parent-threads"] }); onDone(); },
  });
  const submit = (e: FormEvent) => { e.preventDefault(); send.mutate(); };
  return (
    <Loaded query={people}>
      {(list) => (
        <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
          <label className="block">To
            <select required value={to} onChange={(e) => setTo(e.target.value)} className={FIELD}>
              <option value="">Choose a person</option>
              {list.map((p) => <option key={`${p.role}:${p.user_id}`} value={`${p.role}:${p.user_id}`}>{p.name} · {p.title ?? p.role}</option>)}
            </select>
          </label>
          <label className="block">Subject<input required minLength={3} maxLength={160} value={subject} onChange={(e) => setSubject(e.target.value)} className={FIELD} /></label>
          <label className="block">Message<textarea required maxLength={2000} rows={4} value={body} onChange={(e) => setBody(e.target.value)} className={FIELD} /></label>
          {send.isError && <p role="alert" className="text-red-600">{errorMessage(send.error, "Could not send the inquiry.")}</p>}
          <div className="flex justify-end"><Button type="submit" disabled={send.isPending}>Send inquiry</Button></div>
        </form>
      )}
    </Loaded>
  );
}

export function NewInquiry({ child, open, onClose }: { child: ParentChild; open: boolean; onClose: () => void }) {
  return (
    <GlassDialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={`New Inquiry about ${child.name}`}>
      {open && <Form child={child} onDone={onClose} />}
    </GlassDialog>
  );
}
