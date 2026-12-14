import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelComplaint } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { CampusOsError, CampusOsLoading, errorMessage, formatDate } from "@/components/institutions/CampusOsPrimitives";
import { PriorityBadge, TicketStatus } from "../components/ComplaintBadges";
import { CATEGORY_LABEL } from "../complaint-helpers";
import { RaiseTicketModal } from "./RaiseTicketModal";

export function ComplaintsTab({ iid }: { iid: number }) {
  const q = useQuery({ queryKey: ["hostel", "my-complaints", iid], queryFn: () => hostelApi.complaints(iid) });
  const [raising, setRaising] = useState(false);
  const respond = useMutation({
    mutationFn: ({ id, fixed }: { id: number; fixed: boolean }) => (fixed ? hostelApi.confirmComplaint(iid, id) : hostelApi.reopenComplaint(iid, id)),
    onSuccess: (row: HostelComplaint) => { toast.success(row.status === "closed" ? "Thanks, ticket closed" : "Ticket reopened"); void q.refetch(); },
    onError: (cause) => toast.error(errorMessage(cause, "That could not be done.")),
  });
  const rows = q.data ?? [];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink-900">My complaints</h2>
        <Button onClick={() => setRaising(true)}>Raise maintenance ticket</Button>
      </div>
      {q.isLoading && <CampusOsLoading label="Loading your tickets" />}
      {q.isError && <CampusOsError message="Your tickets could not be loaded." retry={() => void q.refetch()} />}
      {!q.isLoading && !q.isError && rows.length === 0 && <p className="rounded-xl border border-dashed border-ink-900/20 p-6 text-center text-sm text-ink-700">No tickets raised.</p>}
      <ul className="space-y-3">
        {rows.map((c) => (
          <li key={c.id} className="space-y-2 rounded-xl border border-ink-900/10 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-ink-900">{c.title}</p>
              <span className="inline-flex items-center gap-1.5"><PriorityBadge priority={c.priority} /><TicketStatus complaint={c} /></span>
            </div>
            <p className="text-sm text-ink-700">{CATEGORY_LABEL[c.category]} · raised {c.created_at ? formatDate(c.created_at) : ""}{c.assigned_to_name ? ` · with ${c.assigned_to_name}` : ""}</p>
            {c.status === "resolved" && (
              <div className="space-y-2 rounded-lg bg-emerald-50 p-3 text-sm">
                <p className="text-emerald-900">Marked fixed{c.resolution_note ? `: ${c.resolution_note}` : "."} Is it sorted?</p>
                <div className="flex gap-2">
                  <Button size="sm" disabled={respond.isPending} onClick={() => respond.mutate({ id: c.id, fixed: true })}>Yes, close it</Button>
                  <Button size="sm" variant="outline" disabled={respond.isPending} onClick={() => respond.mutate({ id: c.id, fixed: false })}>Not fixed</Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <RaiseTicketModal iid={iid} open={raising} onClose={() => setRaising(false)} onRaised={() => { setRaising(false); void q.refetch(); }} />
    </div>
  );
}
