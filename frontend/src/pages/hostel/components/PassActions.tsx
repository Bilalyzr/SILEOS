import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelPass } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { formatTime } from "@/components/institutions/CampusOsPrimitives";
import { gateBlockedReason } from "../pass-helpers";

/** Gate buttons: "Mark checked out" for an approved pass, "Mark checked in" for one that is out. One click, server timestamp. */
export function PassActions({ iid, pass, onChanged }: { iid: number; pass: HostelPass; onChanged: () => void }) {
  const out = useMutation({
    mutationFn: () => hostelApi.gateOut(iid, pass.id),
    onSuccess: (row) => { toast.success(`${row.student_name} checked out at ${formatTime(row.actual_out_at ?? "")}. Roll call shows them on leave.`); onChanged(); },
    onError: (cause) => toast.error(errorMessage(cause, "The student could not be checked out.")),
  });
  const back = useMutation({
    mutationFn: () => hostelApi.gateIn(iid, pass.id),
    onSuccess: (row) => { toast.success(row.returned_late ? `${row.student_name} is back, late.` : `${row.student_name} is back.`); onChanged(); },
    onError: (cause) => toast.error(errorMessage(cause, "The student could not be checked in.")),
  });
  const blocked = gateBlockedReason(pass);
  return (
    <PermissionGate permission="hostel.gatepass.approve">
      {pass.status === "approved" && (
        <Button size="sm" disabled={!!blocked || out.isPending} title={blocked ?? undefined} onClick={(e) => { e.stopPropagation(); out.mutate(); }}>Mark checked out</Button>
      )}
      {(pass.status === "checked_out" || pass.status === "overdue") && (
        <Button size="sm" variant="outline" disabled={back.isPending} onClick={(e) => { e.stopPropagation(); back.mutate(); }}>Mark checked in</Button>
      )}
    </PermissionGate>
  );
}
