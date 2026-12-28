/** Ask the transport desk for a stop change or cancellation, and follow earlier requests. */
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import type { ParentChild, RideRequest } from "@/types/parent";
import { childKey } from "../context/ParentChildContext";
import { day, Loaded, useChildQuery } from "./parts";

const LABEL = { stop_change: "Stop change", cancellation: "Cancel bus service" };

export function RideRequests({ child }: { child: ParentChild }) {
  const client = useQueryClient();
  const query = useChildQuery(child, "transport/requests", parentService.rideRequests);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<RideRequest["request_type"]>("stop_change");
  const [note, setNote] = useState("");
  const send = useMutation({
    mutationFn: () => parentService.createRideRequest(child.student_id, child.institution_id, { request_type: kind, note }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["parent-child", childKey(child), "transport/requests"] });
      setOpen(false);
      setNote("");
    },
  });
  const submit = (e: FormEvent) => { e.preventDefault(); send.mutate(); };
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <Button onClick={() => setOpen(true)}>Request Stop Change / Commute Update</Button>
      <Loaded query={query}>
        {(rows) => (
          <ul className="divide-y divide-slate-100 text-sm text-slate-700">
            {rows.length === 0 && <li className="text-slate-500">No requests sent yet.</li>}
            {rows.map((r) => (
              <li key={r.id} className="py-2">
                <p className="flex items-center justify-between gap-2 font-medium">{LABEL[r.request_type]} · {day(r.created_at)}<StatusBadge status={r.status} label={r.status} /></p>
                <p className="whitespace-pre-line text-xs text-slate-500">{r.note}</p>
                {r.reply && <p className="text-xs">Reply: {r.reply}</p>}
              </li>
            ))}
          </ul>
        )}
      </Loaded>
      <GlassDialog open={open} onOpenChange={(o) => { if (!o && !send.isPending) setOpen(false); }} title={`Commute request for ${child.name}`}>
        <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
          <label className="block">Request
            <select value={kind} onChange={(e) => setKind(e.target.value as RideRequest["request_type"])} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2">
              <option value="stop_change">Stop change</option>
              <option value="cancellation">Cancel bus service</option>
            </select>
          </label>
          <label className="block">Details
            <textarea required minLength={5} maxLength={500} rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" />
          </label>
          {send.isError && <p role="alert" className="text-red-600">{errorMessage(send.error, "Could not send the request.")}</p>}
          <div className="flex justify-end"><Button type="submit" disabled={send.isPending}>Send request</Button></div>
        </form>
      </GlassDialog>
    </section>
  );
}
