/** /hostel/complaints: maintenance and complaint tickets with SLA, assignment and bed maintenance. */
import { useState } from "react";
import { usePermission } from "@/auth/rbac/usePermission";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { WorkspaceFrame, useWorkspace, type WorkspaceContext } from "@/pages/campus/workspace-helpers";
import type { CampusRoleKey } from "@/config/roles";
import { useBlocks, useComplaints, useRefreshHostel } from "./hostel-queries";
import { ComplaintTable } from "./components/ComplaintTable";
import { NewComplaintModal } from "./components/NewComplaintModal";
import { TicketDrawer } from "./components/TicketDrawer";

function Page({ ws, role }: { ws: WorkspaceContext; role: CampusRoleKey }) {
  const iid = ws.institutionId;
  const [openId, setOpenId] = useState<number | null>(null);
  const [logging, setLogging] = useState(false);
  const complaints = useComplaints(iid);
  const blocks = useBlocks(iid);
  const refresh = useRefreshHostel(iid);
  const all = complaints.data ?? [];
  const open = all.find((c) => c.id === openId) ?? null; // re-read after every change
  const breached = all.filter((c) => c.sla_breached).length;
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={false} permission="hostel.complaints.view" title="Complaints & maintenance" subtitle="Tickets from residents and wardens, with SLA clocks and bed maintenance."
      actions={<PermissionGate permission="hostel.complaints.manage"><Button size="sm" onClick={() => setLogging(true)}>Log new complaint</Button></PermissionGate>}
    >
      {breached > 0 && <p role="status" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"><span className="tabular-nums">{breached}</span> open ticket{breached === 1 ? " is" : "s are"} past the SLA.</p>}
      {complaints.isError && <CampusOsError message="Complaints could not be loaded." retry={() => void complaints.refetch()} />}
      <ComplaintTable rows={all} blocks={blocks.data ?? []} loading={complaints.isLoading} onOpen={(c) => setOpenId(c.id)} />
      <TicketDrawer iid={iid} complaint={open} blocks={blocks.data ?? []} onClose={() => setOpenId(null)} onChanged={refresh} />
      {logging && <NewComplaintModal iid={iid} blocks={(blocks.data ?? []).filter((b) => b.active)} open onClose={() => setLogging(false)} onLogged={() => { setLogging(false); refresh(); }} />}
    </WorkspaceFrame>
  );
}

export function HostelComplaints() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  if (!ws || loading) return <WorkspaceFrame role={role} ws={ws} loading permission="hostel.complaints.view" title="Complaints & maintenance">{null}</WorkspaceFrame>;
  return <Page ws={ws} role={role} />;
}
