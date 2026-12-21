import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { RequestStatus, ServiceRequest } from "@/types/campus-admin";
import { Field, TextInput, notify } from "../shared/kit";

export const TYPE_LABEL: Record<string, string> = {
  BONAFIDE: "Bonafide", STUDY_CERT: "Study certificate", CONDUCT_CERT: "Conduct certificate", TC_REQUEST: "Transfer certificate", ID_REISSUE: "ID reissue", GRIEVANCE: "Grievance",
};
const LABEL: Record<RequestStatus, string> = { SUBMITTED: "Submitted", IN_REVIEW: "In review", READY: "Ready", REJECTED: "Rejected" };

/** Move a request Submitted → In Review → Ready (PDF) or Reject with a remark. */
export function RequestDrawer({ institutionId, request, onClose }: { institutionId: number; request: ServiceRequest | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [remark, setRemark] = React.useState("");
  const move = useMutation({
    mutationFn: (to: Exclude<RequestStatus, "SUBMITTED">) => campusAdmin.moveRequest(institutionId, request!.id, to, remark),
    onSuccess: (r) => { notify.ok(`Request is now ${LABEL[r.status].toLowerCase()}`); setRemark(""); void qc.invalidateQueries({ queryKey: ["desk-requests", institutionId] }); onClose(); },
    onError: notify.fail,
  });
  const issue = async () => {
    try {
      const blob = await campusAdmin.certificatePdf(institutionId, request!.id);
      window.open(URL.createObjectURL(blob), "_blank", "noopener");
    } catch (e) { notify.fail(e); }
  };
  return (
    <DetailDrawer open={request !== null} onClose={onClose} title={request ? `${TYPE_LABEL[request.request_type] ?? request.request_type} · #${request.id}` : "Request"}>
      {request ? (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div><dt className="text-ink-500">Student</dt><dd className="font-medium">{request.student}</dd></div>
            <div><dt className="text-ink-500">Status</dt><dd><StatusBadge status={request.status === "READY" ? "approved" : request.status === "REJECTED" ? "rejected" : "pending"} label={LABEL[request.status]} /></dd></div>
            <div className="col-span-2"><dt className="text-ink-500">Purpose</dt><dd>{request.purpose}</dd></div>
            {request.details ? <div className="col-span-2"><dt className="text-ink-500">Details</dt><dd>{request.details}</dd></div> : null}
            {request.remark ? <div className="col-span-2"><dt className="text-ink-500">Remark</dt><dd>{request.remark}</dd></div> : null}
          </dl>
          {request.status === "READY" && request.document_url ? <Button variant="outline" onClick={() => void issue()}>Open certificate PDF</Button> : null}
          {request.next.length > 0 ? (
            <PermissionGate permission="people.members.edit">
              <Field label="Remark" hint="Required when rejecting."><TextInput value={remark} onChange={(e) => setRemark(e.target.value)} /></Field>
              <div className="flex flex-wrap gap-2">
                {request.next.includes("IN_REVIEW") ? <Button disabled={move.isPending} onClick={() => move.mutate("IN_REVIEW")}>Start review</Button> : null}
                {request.next.includes("READY") ? <Button disabled={move.isPending} onClick={() => move.mutate("READY")}>{request.request_type === "GRIEVANCE" ? "Mark resolved" : "Ready (issue PDF)"}</Button> : null}
                <Button variant="outline" disabled={!remark.trim() || move.isPending} onClick={() => move.mutate("REJECTED")}>Reject</Button>
              </div>
            </PermissionGate>
          ) : <p className="text-sm text-ink-500">This request is closed.</p>}
        </div>
      ) : null}
    </DetailDrawer>
  );
}
