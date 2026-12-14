import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";

/** A rejection needs a reason; the student sees it. */
export function RejectDialog({ open, studentName, what = "pass", pending, error, onSubmit, onClose }: { open: boolean; studentName: string; what?: string; pending: boolean; error: string; onSubmit: (reason: string) => void; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const ready = reason.trim().length >= 3;
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title={`Reject ${studentName}'s ${what}`}>
      <form className="campus-form-grid" onSubmit={(e) => { e.preventDefault(); if (ready) onSubmit(reason.trim()); }}>
        {error && <p role="alert" className="campus-error">{error}</p>}
        <label className="campus-form">Reason (shown to the student)<textarea className="campus-select" rows={3} maxLength={300} required value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <div className="campus-form-actions flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!ready || pending}>{pending ? "Rejecting…" : `Reject ${what}`}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
