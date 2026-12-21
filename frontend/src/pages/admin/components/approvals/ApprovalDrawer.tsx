import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { campusAdmin } from "@/api/campus-admin-domain";
import { campusOps } from "@/api/campus-admin-ops";
import type { ApprovalItem } from "@/types/campus-admin";
import { inr, notify } from "../shared/kit";
import { sourceOf } from "./categories";
import { DecisionModals } from "./DecisionModals";

const MONEY_KINDS = new Set(["concession", "refund", "expense"]);

/** One pending request: who asked, the figures, the effect of approving it, and Approve / Reject. */
export function ApprovalDrawer({ institutionId, item, onClose }: { institutionId: number; item: ApprovalItem | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [mode, setMode] = React.useState<"approve" | "reject" | null>(null);
  const detail = useQuery({ queryKey: ["desk-approval", institutionId, item?.key], queryFn: () => campusOps.approvalDetail(institutionId, item!.kind, item!.id), enabled: item !== null });
  const decide = useMutation({
    mutationFn: ({ approve, note }: { approve: boolean; note: string }) => campusAdmin.decide(institutionId, item!.kind, item!.id, approve, note),
    onSuccess: (r) => {
      notify.ok(r.decision === "approved" ? "Approved. The source module is updated" : "Rejected. The requester will see your remark");
      for (const k of ["desk-approvals", "desk-oversight", "desk-bookings", "desk-rooms"]) void qc.invalidateQueries({ queryKey: [k, institutionId] });
      setMode(null);
      onClose();
    },
    onError: (e) => { notify.fail(e); setMode(null); void detail.refetch(); },
  });
  const d = detail.data;
  return (
    <DetailDrawer
      open={item !== null} onClose={onClose} title={item?.title ?? "Request"}
      footer={item ? <><Button variant="outline" disabled={decide.isPending} onClick={() => setMode("reject")}>Reject</Button><Button disabled={decide.isPending} onClick={() => setMode("approve")}>Approve</Button></> : null}
    >
      {item ? (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2"><Badge size="sm" variant="default">{sourceOf(item)}</Badge>{item.high_value ? <Badge size="sm" variant="default">High value</Badge> : null}</div>
          <dl className="grid grid-cols-2 gap-3">
            <div><dt className="text-ink-500">Requested by</dt><dd className="font-medium">{item.requested_by || "Finance office"}</dd></div>
            {MONEY_KINDS.has(item.kind) ? <div><dt className="text-ink-500">Amount</dt><dd className="font-medium tabular-nums">{inr(item.amount)}</dd></div> : null}
            {(d?.facts ?? []).map((f) => <div key={f.label}><dt className="text-ink-500">{f.label}</dt><dd className="font-medium tabular-nums">{f.value || "—"}</dd></div>)}
          </dl>
          {d?.notes ? <div><h4 className="text-ink-500">Supporting notes</h4><p className="mt-1 whitespace-pre-wrap">{d.notes}</p></div> : null}
          {d?.impact ? <p className="rounded-md bg-limestone-100 p-3" data-testid="impact">{d.impact}</p> : null}
          {d?.conflict ? <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-800" data-testid="conflict">⚠ {d.conflict}</p> : null}
          {detail.isError ? <p role="alert" className="text-red-700">This request is no longer pending.</p> : null}
        </div>
      ) : null}
      <DecisionModals mode={mode} title={item?.title ?? ""} pending={decide.isPending} onCancel={() => setMode(null)}
        onApprove={() => decide.mutate({ approve: true, note: "" })} onReject={(note) => decide.mutate({ approve: false, note })} />
    </DetailDrawer>
  );
}
