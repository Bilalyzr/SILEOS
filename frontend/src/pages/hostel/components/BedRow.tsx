import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelBed } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { BedChip } from "./BedChip";

/** Returns a blocked bed to service by closing (or resolving) its maintenance ticket. */
async function returnToService(iid: number, bed: HostelBed) {
  const ticket = (await hostelApi.complaints(iid)).find((c) => c.id === bed.maintenance_complaint_id);
  if (!ticket) throw new Error("This bed was taken out of service outside a ticket and cannot be returned from here.");
  if (ticket.status === "in_progress") return hostelApi.moveComplaint(iid, ticket.id, "resolved", "Returned to service");
  return hostelApi.moveComplaint(iid, ticket.id, "closed", "Returned to service");
}

/** One bed in the drawer: its occupant and the maintenance toggle (free and blocked beds only). */
export function BedRow({ iid, roomId, roomNumber, bed, occupant, onChanged }: { iid: number; roomId: number; roomNumber: string; bed: HostelBed; occupant?: string; onChanged: () => void }) {
  const [asking, setAsking] = useState(false);
  const block = bed.status === "available";
  const mutation = useMutation({
    mutationFn: () =>
      block
        ? hostelApi.raiseComplaint(iid, { category: "maintenance", title: `Bed ${bed.bed_code} in room ${roomNumber} out of service`, room_id: roomId, bed_id: bed.id, blocks_bed: true })
        : returnToService(iid, bed),
    onSuccess: () => {
      toast.success(block ? "Bed taken out of service" : "Bed returned to service");
      setAsking(false);
      onChanged();
    },
    onError: (cause) => toast.error(errorMessage(cause, "The bed could not be changed.")),
  });
  const togglable = bed.status === "available" || bed.status === "maintenance";
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <div className="flex items-center gap-2">
        <BedChip bed={bed} occupant={occupant} />
        <span className="text-sm text-ink-700">{occupant ?? (bed.status === "available" ? "Free" : "")}</span>
      </div>
      {togglable && (
        <PermissionGate permission="hostel.blocks.manage">
          <Button size="sm" variant="outline" onClick={() => setAsking(true)}>
            {block ? "Take out of service" : "Return to service"}
          </Button>
        </PermissionGate>
      )}
      <ConfirmModal
        open={asking}
        title={block ? `Take bed ${bed.bed_code} out of service?` : `Return bed ${bed.bed_code} to service?`}
        message={block ? "It raises a maintenance ticket and nobody can be placed on this bed until the ticket is closed." : "The maintenance ticket is closed and the bed can be allocated again."}
        confirmLabel={block ? "Take out of service" : "Return to service"}
        pending={mutation.isPending}
        onConfirm={() => mutation.mutate()}
        onCancel={() => setAsking(false)}
      />
    </li>
  );
}
