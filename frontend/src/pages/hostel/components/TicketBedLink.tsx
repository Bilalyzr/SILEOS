import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelBlock, type HostelComplaint } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";

/**
 * Links the ticket to a bed of its room. While linked the bed is "under maintenance": the floor matrix shows it and nobody
 * can be placed on it. Resolving or closing the ticket frees it too. Releasing here leaves the ticket open.
 */
export function TicketBedLink({ iid, complaint, blocks, onChanged }: { iid: number; complaint: HostelComplaint; blocks: readonly HostelBlock[]; onChanged: () => void }) {
  const room = blocks.flatMap((b) => b.rooms).find((r) => r.id === complaint.room_id);
  const free = (room?.beds ?? []).filter((b) => b.status === "available");
  const held = room?.beds.find((b) => b.id === complaint.bed_id);
  const [bedId, setBedId] = useState<number | "">("");
  const toggle = useMutation({
    mutationFn: (block: boolean) => hostelApi.setComplaintBed(iid, complaint.id, block ? { blocks_bed: true, bed_id: Number(bedId) } : { blocks_bed: false }),
    onSuccess: (row) => { toast.success(row.blocks_bed ? "Bed is under maintenance" : "Bed returned to service"); setBedId(""); onChanged(); },
    onError: (cause) => toast.error(errorMessage(cause, "The bed could not be changed.")),
  });
  if (!room) return null;
  return (
    <section aria-label="Bed maintenance" className="space-y-2 rounded-lg border border-ink-900/10 p-3">
      <h3 className="text-sm font-semibold">Room {room.number} bed maintenance</h3>
      {complaint.blocks_bed ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm">Bed {held?.bed_code ?? "—"} is <strong>under maintenance</strong> for this ticket and cannot be allocated.</p>
          <Button size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(false)}>Return bed to service</Button>
        </div>
      ) : free.length === 0 ? (
        <p className="text-sm text-ink-500">No free bed in this room to take out of service.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="campus-form">Affected bed
            <select className="campus-select" value={bedId} onChange={(e) => setBedId(Number(e.target.value) || "")}>
              <option value="">Choose a bed</option>
              {free.map((b) => <option key={b.id} value={b.id}>{b.bed_code}</option>)}
            </select>
          </label>
          <Button size="sm" disabled={!bedId || toggle.isPending} onClick={() => toggle.mutate(true)}>Mark under maintenance</Button>
        </div>
      )}
    </section>
  );
}
