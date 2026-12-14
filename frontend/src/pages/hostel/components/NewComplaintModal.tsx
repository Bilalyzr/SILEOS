import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type ComplaintCategory, type ComplaintPriority, type HostelBlock } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { LOGGABLE, CATEGORY_LABEL, PRIORITIES, PRIORITY_LABEL } from "../complaint-helpers";

/** "Log new complaint": for issues reported offline. The ticket is raised by the warden; who reported it goes in the description. */
export function NewComplaintModal({ iid, blocks, open, onClose, onLogged }: { iid: number; blocks: readonly HostelBlock[]; open: boolean; onClose: () => void; onLogged: () => void }) {
  const [category, setCategory] = useState<ComplaintCategory>("electrical");
  const [priority, setPriority] = useState<ComplaintPriority>("medium");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [reporter, setReporter] = useState("");
  const [blockId, setBlockId] = useState<number | "">("");
  const [roomId, setRoomId] = useState<number | "">("");
  const [error, setError] = useState("");
  const rooms = blocks.find((b) => b.id === blockId)?.rooms ?? [];
  const log = useMutation({
    mutationFn: () => hostelApi.raiseComplaint(iid, {
      category, priority, title: title.trim(),
      description: [reporter.trim() && `Reported by ${reporter.trim()}.`, description.trim()].filter(Boolean).join(" "),
      room_id: roomId === "" ? undefined : roomId,
    }),
    onSuccess: () => { toast.success("Complaint logged"); setTitle(""); setDescription(""); setReporter(""); setError(""); onLogged(); },
    onError: (cause) => setError(errorMessage(cause, "The complaint could not be logged.")),
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Log new complaint">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 3) log.mutate(); }}>
        {error && <p role="alert" className="campus-error">{error}</p>}
        <label className="campus-form">What is wrong<input className="campus-select" required minLength={3} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <div className="campus-form-grid">
          <label className="campus-form">Category
            <select className="campus-select" value={category} onChange={(e) => setCategory(e.target.value as ComplaintCategory)}>{LOGGABLE.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select>
          </label>
          <label className="campus-form">Priority
            <select className="campus-select" value={priority} onChange={(e) => setPriority(e.target.value as ComplaintPriority)}>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}</select>
          </label>
          <label className="campus-form">Block
            <select className="campus-select" value={blockId} onChange={(e) => { setBlockId(Number(e.target.value) || ""); setRoomId(""); }}><option value="">Not tied to a room</option>{blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          </label>
          <label className="campus-form">Room
            <select className="campus-select" value={roomId} disabled={!blockId} onChange={(e) => setRoomId(Number(e.target.value) || "")}><option value="">Choose a room</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.number}</option>)}</select>
          </label>
        </div>
        <label className="campus-form">Reported by (resident or visitor)<input className="campus-select" maxLength={80} value={reporter} onChange={(e) => setReporter(e.target.value)} /></label>
        <label className="campus-form">Details<textarea className="campus-select" rows={3} maxLength={900} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <p className="text-xs text-ink-500">The SLA clock starts now and follows the priority.</p>
        <div className="campus-form-actions flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={title.trim().length < 3 || log.isPending}>{log.isPending ? "Logging…" : "Log complaint"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
