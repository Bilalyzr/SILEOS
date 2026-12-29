/** Leave applications for the child and where each one stands. */
import { useState } from "react";
import { parentService } from "@/api/parent";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import type { LeaveEntry, ParentChild } from "@/types/parent";
import { day, Loaded, useChildQuery } from "./parts";
import { downloadBlob } from "./download";
import { LeaveForm } from "./LeaveForm";

export const LEAVE_TYPES: Record<LeaveEntry["leave_type"], string> = { MEDICAL: "Medical", PERSONAL: "Family", ON_DUTY_EVENT: "Event" };

function ProofCell({ child, leave }: { child: ParentChild; leave: LeaveEntry }) {
  const [failed, setFailed] = useState(false);
  if (leave.attachment_url) return <a className="underline" href={leave.attachment_url} target="_blank" rel="noreferrer">Open</a>;
  if (!leave.proof_file) return <>—</>;
  const name = leave.proof_file;
  const open = () => {
    setFailed(false);
    parentService.leaveProof(child.student_id, child.institution_id, name)
      .then((blob) => downloadBlob(blob, name))
      .catch(() => setFailed(true));
  };
  return (
    <>
      <button type="button" className="underline" onClick={open}>View proof</button>
      {failed && <span role="alert" className="block text-xs text-red-600">Could not open it.</span>}
    </>
  );
}

export function LeaveTab({ child }: { child: ParentChild }) {
  const query = useChildQuery(child, "leaves", parentService.leaves);
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-3">
      <Button onClick={() => setOpen(true)}>Submit Leave Application</Button>
      <Loaded query={query}>
        {(rows) => (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            searchKeys={["reason"]}
            emptyTitle="No leave applications yet"
            columns={[
              { key: "leave_type", header: "Type", render: (r) => LEAVE_TYPES[r.leave_type] },
              { key: "from_date", header: "Dates", render: (r) => `${day(r.from_date)} – ${day(r.to_date)}` },
              { key: "reason", header: "Reason", render: (r) => <span className="whitespace-pre-line">{r.reason}</span> },
              { key: "attachment_url", header: "Document", render: (r) => <ProofCell child={child} leave={r} /> },
              { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} label={r.status[0] + r.status.slice(1).toLowerCase()} /> },
              { key: "review_remark", header: "Teacher remark", render: (r) => r.review_remark || "—" },
            ]}
          />
        )}
      </Loaded>
      <LeaveForm child={child} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
