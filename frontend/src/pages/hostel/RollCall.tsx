/** /hostel/roll-call: take attendance per block and session, and review the history. */
import { useEffect, useMemo, useState } from "react";
import { usePermission } from "@/auth/rbac/usePermission";
import { CampusOsError, CampusOsLoading, CampusOsPanel } from "@/components/institutions/CampusOsPrimitives";
import { WorkspaceFrame, useWorkspace, type WorkspaceContext } from "@/pages/campus/workspace-helpers";
import type { CampusRoleKey } from "@/config/roles";
import { useBlocks, useRefreshHostel, useRollSession } from "./hostel-queries";
import { floors, todayLocal } from "./rollcall-helpers";
import { RollBoard } from "./components/RollBoard";
import { RollControls, type RollFilter } from "./components/RollControls";
import { RollHistory } from "./components/RollHistory";

const TABS = [{ id: "take", label: "Take roll call" }, { id: "history", label: "Attendance history & logs" }] as const;

function Page({ ws, role }: { ws: WorkspaceContext; role: CampusRoleKey }) {
  const iid = ws.institutionId;
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("take");
  const [filter, setFilter] = useState<RollFilter>({ day: todayLocal(), blockId: null, floor: "", session: "night_curfew" });
  const blocks = useBlocks(iid);
  const refresh = useRefreshHostel(iid);
  const active = (blocks.data ?? []).filter((b) => b.active);
  useEffect(() => { if (filter.blockId === null && active.length) setFilter((f) => ({ ...f, blockId: active[0].id })); }, [active, filter.blockId]);
  const session = useRollSession(iid, filter.blockId, filter.day, filter.session);
  const floorOptions = useMemo(() => floors(session.data?.entries ?? []), [session.data]);

  return (
    <WorkspaceFrame role={role} ws={ws} loading={false} permission="hostel.rollcall.view" title="Roll call" subtitle="Morning, evening and night attendance. Residents out on a gate pass show as on leave.">
      <div role="tablist" aria-label="Roll call" className="flex gap-2 border-b border-ink-900/10 pb-2">
        {TABS.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === t.id ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-900/5"}`}>{t.label}</button>
        ))}
      </div>
      {tab === "take" && (
        <CampusOsPanel title="Attendance">
          <div className="space-y-4">
            <RollControls blocks={active} floorOptions={floorOptions} value={filter} onChange={setFilter} />
            {blocks.isLoading && <CampusOsLoading label="Loading blocks" />}
            {!blocks.isLoading && active.length === 0 && <p className="text-sm text-ink-500">There are no hostel blocks yet.</p>}
            {session.isLoading && filter.blockId !== null && <CampusOsLoading label="Opening roll call" />}
            {session.isError && <CampusOsError message="The roll call could not be opened. It may belong to another warden's block." retry={() => void session.refetch()} />}
            {session.data && <RollBoard iid={iid} call={session.data} floor={filter.floor} onChanged={refresh} />}
          </div>
        </CampusOsPanel>
      )}
      {tab === "history" && <RollHistory iid={iid} />}
    </WorkspaceFrame>
  );
}

export function HostelRollCall() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  if (!ws || loading) return <WorkspaceFrame role={role} ws={ws} loading permission="hostel.rollcall.view" title="Roll call">{null}</WorkspaceFrame>;
  return <Page ws={ws} role={role} />;
}
