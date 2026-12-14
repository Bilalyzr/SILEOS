import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type ComplaintCategory, type ComplaintPriority } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { CATEGORY_LABEL, LOGGABLE, PRIORITIES, PRIORITY_LABEL } from "../complaint-helpers";

/** A resident's ticket is always about their own room, so there is no room picker. */
export function RaiseTicketModal({ iid, open, onClose, onRaised }: { iid: number; open: boolean; onClose: () => void; onRaised: () => void }) {
  const [category, setCategory] = useState<ComplaintCategory>("electrical");
  const [priority, setPriority] = useState<ComplaintPriority>("medium");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const raise = useMutation({
    mutationFn: () => hostelApi.raiseComplaint(iid, { category, priority, title: title.trim(), description: description.trim() }),
    onSuccess: () => { toast.success("Ticket raised"); setTitle(""); setDescription(""); setError(""); onRaised(); },
    onError: (cause) => setError(errorMessage(cause, "The ticket could not be raised.")),
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Raise maintenance ticket">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 3) raise.mutate(); }}>
        {error && <p role="alert" className="campus-error">{error}</p>}
        <label className="campus-form">What is wrong<input className="campus-select" required minLength={3} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <div className="campus-form-grid">
          <label className="campus-form">Category
            <select className="campus-select" value={category} onChange={(e) => setCategory(e.target.value as ComplaintCategory)}>{LOGGABLE.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select>
          </label>
          <label className="campus-form">How urgent
            <select className="campus-select" value={priority} onChange={(e) => setPriority(e.target.value as ComplaintPriority)}>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}</select>
          </label>
        </div>
        <label className="campus-form">Details<textarea className="campus-select" rows={3} maxLength={900} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <div className="campus-form-actions flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={title.trim().length < 3 || raise.isPending}>{raise.isPending ? "Raising…" : "Raise ticket"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
