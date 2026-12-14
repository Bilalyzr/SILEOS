/** /hostel/gate-passes: approvals, gate check-out and check-in, overdue alerts, slips and manual passes. */
import { useState } from "react";
import { usePermission } from "@/auth/rbac/usePermission";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { WorkspaceFrame, useWorkspace, type WorkspaceContext } from "@/pages/campus/workspace-helpers";
import type { CampusRoleKey } from "@/config/roles";
import type { HostelPass } from "@/api/campus-hostel";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { useRefreshHostel, usePasses, useResidents } from "./hostel-queries";
import { inTab, PASS_TABS, tabCount, type PassTab } from "./pass-helpers";
import { ManualPassModal } from "./components/ManualPassModal";
import { PassDrawer } from "./components/PassDrawer";
import { PassSlipModal } from "./components/PassSlipModal";
import { PassTable } from "./components/PassTable";

const EMPTY: Record<PassTab, string> = {
  pending: "Nothing is waiting for approval",
  ready: "No approved pass is waiting at the gate",
  out: "Nobody is out right now",
  overdue: "Nobody is overdue",
  all: "No passes yet",
};

function Page({ ws, role }: { ws: WorkspaceContext; role: CampusRoleKey }) {
  const iid = ws.institutionId;
  const [tab, setTab] = useState<PassTab>("pending");
  const [openId, setOpenId] = useState<number | null>(null);
  const [slipId, setSlipId] = useState<number | null>(null);
  const [issuing, setIssuing] = useState(false);
  const passes = usePasses(iid);
  const residents = useResidents(iid);
  const refresh = useRefreshHostel(iid);
  const all = passes.data ?? [];
  const find = (id: number | null): HostelPass | null => all.find((p) => p.id === id) ?? null; // re-read after every change
  const open = find(openId);
  const overdue = tabCount(all, "overdue");

  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={false} permission="hostel.gatepass.view" title="Gate passes" subtitle="Approve outings, record who leaves and returns, and chase overdue students."
      actions={<PermissionGate permission="hostel.gatepass.approve"><Button size="sm" onClick={() => setIssuing(true)}>Issue manual pass</Button></PermissionGate>}
    >
      {overdue > 0 && <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800"><span className="tabular-nums">{overdue}</span> student{overdue === 1 ? " is" : "s are"} overdue.</p>}
      <div role="tablist" aria-label="Pass status" className="flex flex-wrap gap-2 border-b border-ink-900/10 pb-2">
        {PASS_TABS.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === t.id ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-900/5"}`}>
            {t.label} <span className={`tabular-nums ${t.id === "overdue" && overdue ? "font-bold text-rose-600" : "opacity-70"}`}>{tabCount(all, t.id)}</span>
          </button>
        ))}
      </div>
      {passes.isError && <CampusOsError message="Gate passes could not be loaded." retry={() => void passes.refetch()} />}
      <PassTable iid={iid} rows={all.filter((p) => inTab(p, tab))} loading={passes.isLoading} emptyTitle={EMPTY[tab]} onOpen={(p) => setOpenId(p.id)} onSlip={(p) => setSlipId(p.id)} onChanged={refresh} />
      <PassDrawer iid={iid} pass={open} resident={residents.data?.find((r) => r.member_id === open?.member_id)} onClose={() => setOpenId(null)} onChanged={refresh} />
      <PassSlipModal iid={iid} pass={find(slipId)} onClose={() => setSlipId(null)} />
      {issuing && <ManualPassModal iid={iid} residents={residents.data ?? []} open onClose={() => setIssuing(false)} onIssued={(p) => { setIssuing(false); setTab("ready"); setSlipId(p.id); refresh(); }} />}
    </WorkspaceFrame>
  );
}

export function HostelGatePasses() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  if (!ws || loading) return <WorkspaceFrame role={role} ws={ws} loading permission="hostel.gatepass.view" title="Gate passes">{null}</WorkspaceFrame>;
  return <Page ws={ws} role={role} />;
}
