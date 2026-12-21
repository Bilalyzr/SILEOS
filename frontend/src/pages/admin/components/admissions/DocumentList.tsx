import * as React from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import type { DeskDocument } from "@/types/campus-admin";
import { TextInput } from "../shared/kit";

/** The applicant's checklist: verify, waive or reject each item (a rejection needs a reason). */
export function DocumentList({ documents, busy, onCheck }: {
  documents: readonly DeskDocument[]; busy: boolean; onCheck: (doc: DeskDocument, status: "verified" | "rejected" | "waived", reason?: string) => void;
}) {
  const [rejecting, setRejecting] = React.useState<number | null>(null);
  const [reason, setReason] = React.useState("");
  if (documents.length === 0) return <p className="text-sm text-ink-500">No checklist yet. Add documents from Admissions → Applications.</p>;
  return (
    <ul className="divide-y divide-ink-900/10 rounded-lg border border-ink-900/10">
      {documents.map((d) => (
        <li key={d.id} className="space-y-2 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink-900">{d.label}{d.required ? " *" : ""}</p>
              {d.rejection_reason ? <p className="text-xs text-red-700">{d.rejection_reason}</p> : null}
            </div>
            <StatusBadge status={d.status} />
          </div>
          <PermissionGate permission="admissions.applications.edit">
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="outline" disabled={busy || d.status === "verified"} onClick={() => onCheck(d, "verified")}>Verify</Button>
              <Button size="sm" variant="outline" disabled={busy || d.status === "waived" || d.required} onClick={() => onCheck(d, "waived")}>Waive</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => { setRejecting(d.id); setReason(""); }}>Reject</Button>
            </div>
          </PermissionGate>
          {rejecting === d.id ? (
            <div className="flex gap-2">
              <TextInput placeholder="Why is it rejected?" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button size="sm" disabled={!reason.trim() || busy} onClick={() => { onCheck(d, "rejected", reason); setRejecting(null); }}>Confirm</Button>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
