import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelComplaint } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { errorMessage, formatDate, formatTime } from "@/components/institutions/CampusOsPrimitives";
import { useAssignees } from "../hostel-queries";

/** Assign (or reassign) an open ticket. The SLA due date comes from the priority and is shown, not edited. */
export function TicketAssign({ iid, complaint, onChanged }: { iid: number; complaint: HostelComplaint; onChanged: () => void }) {
  const people = useAssignees(iid);
  const [memberId, setMemberId] = useState<number | "">(complaint.assigned_to ?? "");
  const assign = useMutation({
    mutationFn: () => hostelApi.assignComplaint(iid, complaint.id, Number(memberId)),
    onSuccess: (row) => { toast.success(`Assigned to ${row.assigned_to_name}`); onChanged(); },
    onError: (cause) => toast.error(errorMessage(cause, "The ticket could not be assigned.")),
  });
  return (
    <section aria-label="Assignment" className="space-y-2 rounded-lg border border-ink-900/10 p-3">
      <h3 className="text-sm font-semibold">{complaint.assigned_to_name ? `Assigned to ${complaint.assigned_to_name}` : "Assign technician or staff"}</h3>
      <div className="flex flex-wrap items-end gap-2">
        <label className="campus-form flex-1">Staff member
          <select className="campus-select" value={memberId} onChange={(e) => setMemberId(Number(e.target.value) || "")}>
            <option value="">Choose…</option>
            {people.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.role})</option>)}
          </select>
        </label>
        <Button size="sm" disabled={!memberId || assign.isPending || memberId === complaint.assigned_to} onClick={() => assign.mutate()}>{complaint.assigned_to ? "Reassign" : "Assign"}</Button>
      </div>
      <p className="text-xs text-ink-500">SLA due {formatDate(complaint.sla_due_at)} {formatTime(complaint.sla_due_at)}, set by the {complaint.priority} priority.</p>
    </section>
  );
}
