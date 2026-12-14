/** /hostel/allocation: new allocation, room transfers, vacate and checkout. */
import { useState } from "react";
import { usePermission } from "@/auth/rbac/usePermission";
import { CampusOsPanel } from "@/components/institutions/CampusOsPrimitives";
import { WorkspaceFrame, useWorkspace, type WorkspaceContext } from "@/pages/campus/workspace-helpers";
import type { CampusRoleKey } from "@/config/roles";
import { useArchive, useBlocks, useCandidates, useRefreshHostel, useResidents, useTransfers } from "./hostel-queries";
import { ApplicationsPanel } from "./components/ApplicationsPanel";
import { CheckoutPanel } from "./components/CheckoutPanel";
import { NewAllocation } from "./components/NewAllocation";
import { TransferHistory } from "./components/TransferHistory";
import { TransferPanel } from "./components/TransferPanel";
import { VacatedArchive } from "./components/VacatedArchive";

const TABS = [
  { id: "applications", label: "Applications" },
  { id: "new", label: "New allocation" },
  { id: "transfer", label: "Room transfers" },
  { id: "checkout", label: "Vacate & checkout" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function Page({ ws, role }: { ws: WorkspaceContext; role: CampusRoleKey }) {
  const iid = ws.institutionId;
  const [tab, setTab] = useState<TabId>("applications");
  const blocks = useBlocks(iid);
  const candidates = useCandidates(iid);
  const residents = useResidents(iid);
  const transfers = useTransfers(iid);
  const archive = useArchive(iid);
  const refresh = useRefreshHostel(iid);

  return (
    <WorkspaceFrame role={role} ws={ws} loading={false} permission="hostel.rooms.allocate" title="Bed allocation" subtitle="Place students, move them between rooms and check them out.">
      <div role="tablist" aria-label="Allocation steps" className="flex gap-2 border-b border-ink-900/10 pb-2">
        {TABS.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === t.id ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-900/5"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "applications" && (
        <CampusOsPanel title="Hostel applications"><ApplicationsPanel iid={iid} blocks={blocks.data ?? []} onAllocated={refresh} /></CampusOsPanel>
      )}
      {tab === "new" && (
        <CampusOsPanel title="Allocate a bed">
          <NewAllocation iid={iid} blocks={blocks.data ?? []} candidates={candidates.data ?? []} onDone={refresh} />
        </CampusOsPanel>
      )}
      {tab === "transfer" && (
        <div className="space-y-6">
          <CampusOsPanel title="Transfer a resident"><TransferPanel iid={iid} blocks={blocks.data ?? []} residents={residents.data ?? []} onDone={refresh} /></CampusOsPanel>
          <CampusOsPanel title="Transfer history"><TransferHistory rows={transfers.data ?? []} loading={transfers.isLoading} /></CampusOsPanel>
        </div>
      )}
      {tab === "checkout" && (
        <div className="space-y-6">
          <CampusOsPanel title="Vacate a resident"><CheckoutPanel iid={iid} residents={residents.data ?? []} onDone={refresh} /></CampusOsPanel>
          <CampusOsPanel title="Vacated archive"><VacatedArchive rows={archive.data ?? []} loading={archive.isLoading} /></CampusOsPanel>
        </div>
      )}
    </WorkspaceFrame>
  );
}

export function HostelAllocation() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  if (!ws || loading) {
    return <WorkspaceFrame role={role} ws={ws} loading permission="hostel.rooms.allocate" title="Bed allocation">{null}</WorkspaceFrame>;
  }
  return <Page ws={ws} role={role} />;
}
