import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type ComplaintStatus, type HostelComplaint } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { NEXT } from "../complaint-helpers";

type Step = "in_progress" | "resolved" | "closed";

const LABEL: Record<Step, string> = { in_progress: "Start work", resolved: "Mark resolved", closed: "Close ticket" };
const isStep = (s: ComplaintStatus): s is Step => s === "in_progress" || s === "resolved" || s === "closed";

/** Moves a ticket along its lifecycle. Resolving needs a note on what was done. Only the moves the server allows are offered. */
export function TicketSteps({ iid, complaint, onChanged }: { iid: number; complaint: HostelComplaint; onChanged: () => void }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const move = useMutation({
    mutationFn: (status: Step) => hostelApi.moveComplaint(iid, complaint.id, status, note.trim()),
    onSuccess: (row) => { toast.success(`Ticket ${row.status.replace("_", " ")}`); setNote(""); setError(""); onChanged(); },
    onError: (cause) => setError(errorMessage(cause, "The ticket could not be updated.")),
  });
  const steps = NEXT[complaint.status].filter(isStep);
  if (steps.length === 0) return complaint.resolution_note ? <p className="rounded-lg bg-ink-900/5 px-3 py-2 text-sm">Resolution: {complaint.resolution_note}</p> : null;
  const resolving = steps.includes("resolved");
  return (
    <section aria-label="Progress" className="space-y-2">
      {error && <p role="alert" className="campus-error">{error}</p>}
      {complaint.resolution_note && <p className="rounded-lg bg-ink-900/5 px-3 py-2 text-sm">Resolution: {complaint.resolution_note}</p>}
      {resolving && <label className="campus-form">Resolution notes (required to resolve)<textarea className="campus-select" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>}
      <div className="flex flex-wrap gap-2">
        {steps.map((s) => (
          <Button key={s} size="sm" variant={s === "closed" ? "outline" : "default"} disabled={move.isPending || (s === "resolved" && note.trim().length < 3)} onClick={() => move.mutate(s)}>{complaint.status === "resolved" && s === "in_progress" ? "Reopen work" : LABEL[s]}</Button>
        ))}
      </div>
      {complaint.status === "open" && <p className="text-xs text-ink-500">Assign someone to start work on this ticket, or close it if it is not valid.</p>}
    </section>
  );
}
