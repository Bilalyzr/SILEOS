import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type PassKind } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { ISSUE_KINDS, KIND_LABEL, NEEDS_GUARDIAN } from "../pass-helpers";
import { toIso } from "./student-helpers";

export function RequestPassModal({ iid, open, onClose, onSent }: { iid: number; open: boolean; onClose: () => void; onSent: () => void }) {
  const [kind, setKind] = useState<PassKind>("day_outing");
  const [reason, setReason] = useState("");
  const [destination, setDestination] = useState("");
  const [leaves, setLeaves] = useState("");
  const [returns, setReturns] = useState("");
  const [error, setError] = useState("");
  const send = useMutation({
    mutationFn: () => hostelApi.createPass(iid, { kind, reason: reason.trim(), destination: destination.trim() || undefined, leaves_at: toIso(leaves), returns_at: toIso(returns) }),
    onSuccess: () => { toast.success("Pass requested. The warden will review it."); setReason(""); setDestination(""); setLeaves(""); setReturns(""); setError(""); onSent(); },
    onError: (cause) => setError(errorMessage(cause, "The pass could not be requested.")),
  });
  const backwards = !!leaves && !!returns && new Date(returns) <= new Date(leaves);
  const ready = reason.trim().length >= 3 && !!leaves && !!returns && !backwards;
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Request gate pass">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (ready) send.mutate(); }}>
        {error && <p role="alert" className="campus-error">{error}</p>}
        <label className="campus-form">Type
          <select className="campus-select" value={kind} onChange={(e) => setKind(e.target.value as PassKind)}>{ISSUE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
        </label>
        {NEEDS_GUARDIAN.includes(kind) && <p className="text-xs text-ink-500">The hostel confirms this with your guardian before you can leave.</p>}
        <label className="campus-form">Reason<input className="campus-select" required minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <label className="campus-form">Where are you going<input className="campus-select" maxLength={200} value={destination} onChange={(e) => setDestination(e.target.value)} /></label>
        <div className="campus-form-grid">
          <label className="campus-form">Leaving<input type="datetime-local" className="campus-select" required value={leaves} onChange={(e) => setLeaves(e.target.value)} /></label>
          <label className="campus-form">Back by<input type="datetime-local" className="campus-select" required value={returns} onChange={(e) => setReturns(e.target.value)} /></label>
        </div>
        {backwards && <p role="alert" className="campus-error">Back-by time must be after the leaving time.</p>}
        <div className="campus-form-actions flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!ready || send.isPending}>{send.isPending ? "Sending…" : "Request pass"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
