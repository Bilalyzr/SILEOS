import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelPass } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { NEEDS_GUARDIAN } from "../pass-helpers";
import { RejectDialog } from "./RejectDialog";

/** Guardian check plus Approve / Reject for a pass. Only staff with approval rights see the controls. */
export function PassDecision({ iid, pass, onChanged }: { iid: number; pass: HostelPass; onChanged: () => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState("");
  const verify = useMutation({
    mutationFn: () => hostelApi.verifyGuardian(iid, pass.id),
    onSuccess: () => { toast.success("Guardian recorded as contacted"); onChanged(); },
    onError: (cause) => toast.error(errorMessage(cause, "The guardian check could not be saved.")),
  });
  const approve = useMutation({
    mutationFn: () => hostelApi.approvePass(iid, pass.id),
    onSuccess: () => { toast.success("Pass approved"); onChanged(); },
    onError: (cause) => toast.error(errorMessage(cause, "The pass could not be approved.")),
  });
  const reject = useMutation({
    mutationFn: (reason: string) => hostelApi.rejectPass(iid, pass.id, reason),
    onSuccess: () => { toast.success("Pass rejected"); setRejecting(false); setError(""); onChanged(); },
    onError: (cause) => setError(errorMessage(cause, "The pass could not be rejected.")),
  });
  const open = pass.status === "pending" || pass.status === "approved";
  return (
    <PermissionGate permission="hostel.gatepass.approve">
      {open && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={pass.guardian_verified} disabled={pass.guardian_verified || pass.guardian_decision === "DECLINED" || verify.isPending} onChange={() => verify.mutate()} />
          Guardian contacted / verified{NEEDS_GUARDIAN.includes(pass.kind) ? " (required before this student leaves)" : ""}
        </label>
      )}
      {pass.guardian_decision === "DECLINED" && (
        <p role="alert" className="text-sm font-medium text-red-600">Declined by the guardian: {pass.guardian_decision_reason}</p>
      )}
      {pass.status === "pending" && (
        <div className="flex gap-2">
          <Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate()}>Approve</Button>
          <Button size="sm" variant="outline" onClick={() => setRejecting(true)}>Reject</Button>
        </div>
      )}
      <RejectDialog open={rejecting} studentName={pass.student_name ?? "student"} pending={reject.isPending} error={error} onSubmit={(reason) => reject.mutate(reason)} onClose={() => { setRejecting(false); setError(""); }} />
    </PermissionGate>
  );
}
