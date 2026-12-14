import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelApplication, type HostelBlock, type MemberGender } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";

/** Approving an application places the student in a room, with every normal allocation rule. */
export function ApproveApplicationModal({ iid, application, blocks, onClose, onDone }: { iid: number; application: HostelApplication | null; blocks: readonly HostelBlock[]; onClose: () => void; onDone: () => void }) {
  const [blockId, setBlockId] = useState<number | "">(application?.preferred_block_id ?? "");
  const [roomId, setRoomId] = useState<number | "">("");
  const [gender, setGender] = useState<MemberGender | "">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const rooms = (blocks.find((b) => b.id === blockId)?.rooms ?? []).filter((r) => r.active && r.occupied < r.capacity);
  const approve = useMutation({
    mutationFn: () => hostelApi.approveApplication(iid, application!.id, { room_id: Number(roomId), gender: gender || undefined, note: note.trim() }),
    onSuccess: () => { toast.success(`${application?.student_name ?? "Student"} has a bed`); setError(""); onDone(); },
    onError: (cause) => setError(errorMessage(cause, "The bed could not be allocated.")),
  });
  return (
    <GlassDialog open={!!application} onOpenChange={(o) => !o && onClose()} title={`Approve ${application?.student_name ?? "application"}`}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (roomId !== "") approve.mutate(); }}>
        {error && <p role="alert" className="campus-error">{error}</p>}
        <p className="text-sm text-ink-700">Asked for: {application?.preferred_block_name ?? "any block"}, {application?.room_type} room. &ldquo;{application?.reason}&rdquo;</p>
        <div className="campus-form-grid">
          <label className="campus-form">Block
            <select className="campus-select" value={blockId} onChange={(e) => { setBlockId(Number(e.target.value) || ""); setRoomId(""); }}>
              <option value="">Choose a block</option>
              {blocks.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label className="campus-form">Room (with a free bed)
            <select className="campus-select" value={roomId} disabled={!blockId} onChange={(e) => setRoomId(Number(e.target.value) || "")}>
              <option value="">Choose a room</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.number} · {r.capacity - r.occupied} free</option>)}
            </select>
          </label>
        </div>
        <label className="campus-form">Student&apos;s gender, if not on file (needed for a boys or girls block)
          <select className="campus-select" value={gender} onChange={(e) => setGender(e.target.value as MemberGender | "")}>
            <option value="">Already recorded</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
          </select>
        </label>
        <label className="campus-form">Note to the student (optional)<input className="campus-select" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="campus-form-actions flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={roomId === "" || approve.isPending}>{approve.isPending ? "Allocating…" : "Approve and allocate"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
