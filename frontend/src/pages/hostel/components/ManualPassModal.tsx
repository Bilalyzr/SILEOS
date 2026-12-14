import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelPass, type HostelResident, type PassKind } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { ISSUE_KINDS, KIND_LABEL, localInput, toInstant } from "../pass-helpers";
import { ResidentPicker } from "./ResidentPicker";

/** "Issue manual pass": staff create an approved pass for a resident (emergencies). It is logged as issued by staff. */
export function ManualPassModal({ iid, residents, open, onClose, onIssued }: { iid: number; residents: readonly HostelResident[]; open: boolean; onClose: () => void; onIssued: (pass: HostelPass) => void }) {
  const [memberId, setMemberId] = useState<number | null>(null);
  const [kind, setKind] = useState<PassKind>("medical");
  const [reason, setReason] = useState("");
  const [destination, setDestination] = useState("");
  const [leaves, setLeaves] = useState(() => localInput(new Date()));
  const [returns, setReturns] = useState(() => localInput(new Date(Date.now() + 6 * 3600_000)));
  const [error, setError] = useState("");
  const issue = useMutation({
    mutationFn: () => hostelApi.manualPass(iid, { member_id: memberId!, kind, reason: reason.trim(), destination: destination.trim(), leaves_at: toInstant(leaves), returns_at: toInstant(returns) }),
    onSuccess: (pass) => { toast.success(`Pass issued for ${pass.student_name}`); setMemberId(null); setReason(""); setDestination(""); setError(""); onIssued(pass); },
    onError: (cause) => setError(errorMessage(cause, "The pass could not be issued.")),
  });
  const ready = !!memberId && reason.trim().length >= 3 && !!leaves && !!returns && returns > leaves;
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Issue manual pass">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (ready) issue.mutate(); }}>
        {error && <p role="alert" className="campus-error">{error}</p>}
        <ResidentPicker residents={residents} value={memberId} onChange={setMemberId} />
        <div className="campus-form-grid">
          <label className="campus-form">Pass type
            <select className="campus-select" value={kind} onChange={(e) => setKind(e.target.value as PassKind)}>
              {ISSUE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </label>
          <label className="campus-form">Destination<input className="campus-select" maxLength={200} value={destination} onChange={(e) => setDestination(e.target.value)} /></label>
          <label className="campus-form">Leaves<input className="campus-select" type="datetime-local" required value={leaves} onChange={(e) => setLeaves(e.target.value)} /></label>
          <label className="campus-form">Must be back by<input className="campus-select" type="datetime-local" required min={leaves} value={returns} onChange={(e) => setReturns(e.target.value)} /></label>
        </div>
        <label className="campus-form">Reason<textarea className="campus-select" rows={2} maxLength={500} required value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <p className="text-xs text-ink-500">The pass is approved at once. Home leave and vacation still need the guardian check before the student can leave.</p>
        <div className="campus-form-actions flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!ready || issue.isPending}>{issue.isPending ? "Issuing…" : "Issue pass"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
