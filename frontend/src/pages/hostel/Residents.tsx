/** /hostel/residents: who lives where, and who visited. */
import { useState } from "react";
import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace, type WorkspaceContext } from "@/pages/campus/workspace-helpers";
import type { CampusRoleKey } from "@/config/roles";
import type { HostelResident } from "@/api/campus-hostel";
import { useRefreshHostel, useResidents, useVisitors } from "./hostel-queries";
import { ResidentDrawer } from "./components/ResidentDrawer";
import { ResidentsTable } from "./components/ResidentsTable";
import { VisitorLog } from "./components/VisitorLog";

const TABS = [{ id: "residents", label: "Active residents" }, { id: "visitors", label: "Visitor log" }] as const;

function Page({ ws, role }: { ws: WorkspaceContext; role: CampusRoleKey }) {
  const iid = ws.institutionId;
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("residents");
  const [open, setOpen] = useState<number | null>(null);
  const residents = useResidents(iid);
  const visitors = useVisitors(iid);
  const refresh = useRefreshHostel(iid);
  const rows = residents.data ?? [];
  const selected: HostelResident | null = rows.find((r) => r.member_id === open) ?? null;
  return (
    <WorkspaceFrame role={role} ws={ws} loading={false} permission="hostel.residents.view" title="Residents" subtitle="Everyone with a bed, their guardians and fee status, and the visitor log.">
      <div role="tablist" aria-label="Residents" className="flex gap-2 border-b border-ink-900/10 pb-2">
        {TABS.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === t.id ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-900/5"}`}>{t.label}</button>
        ))}
      </div>
      {tab === "residents" && <ResidentsTable rows={rows} loading={residents.isLoading} onOpen={(r) => setOpen(r.member_id)} />}
      {tab === "visitors" && <VisitorLog iid={iid} residents={rows} visitors={visitors.data ?? []} loading={visitors.isLoading} onChanged={refresh} />}
      <ResidentDrawer resident={selected} onClose={() => setOpen(null)} />
    </WorkspaceFrame>
  );
}

export function HostelResidents() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  if (!ws || loading) {
    return <WorkspaceFrame role={role} ws={ws} loading permission="hostel.residents.view" title="Residents">{null}</WorkspaceFrame>;
  }
  return <Page ws={ws} role={role} />;
}
