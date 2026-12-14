/** /hostel/mess: kitchen headcount, weekly menu, resident meal plans, rebates and feedback. */
import { useState } from "react";
import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace, type WorkspaceContext } from "@/pages/campus/workspace-helpers";
import type { CampusRoleKey } from "@/config/roles";
import { HeadcountTab } from "./components/HeadcountTab";
import { MenuTab } from "./components/MenuTab";
import { PlansTab } from "./components/PlansTab";
import { RebatesTab } from "./components/RebatesTab";

const TABS = [
  { id: "headcount", label: "Today's kitchen headcount" },
  { id: "menu", label: "Weekly menu" },
  { id: "plans", label: "Resident meal plans" },
  { id: "rebates", label: "Rebates & feedback" },
] as const;

function Page({ ws, role }: { ws: WorkspaceContext; role: CampusRoleKey }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("headcount");
  const iid = ws.institutionId;
  return (
    <WorkspaceFrame role={role} ws={ws} loading={false} permission="hostel.mess.view" title="Mess & dining" subtitle="Plates to cook today, the weekly menu, who eats what, and rebates.">
      <div role="tablist" aria-label="Mess" className="flex flex-wrap gap-2 border-b border-ink-900/10 pb-2">
        {TABS.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === t.id ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-900/5"}`}>{t.label}</button>
        ))}
      </div>
      {tab === "headcount" && <HeadcountTab iid={iid} />}
      {tab === "menu" && <MenuTab iid={iid} />}
      {tab === "plans" && <PlansTab iid={iid} />}
      {tab === "rebates" && <RebatesTab iid={iid} />}
    </WorkspaceFrame>
  );
}

export function HostelMess() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  if (!ws || loading) return <WorkspaceFrame role={role} ws={ws} loading permission="hostel.mess.view" title="Mess & dining">{null}</WorkspaceFrame>;
  return <Page ws={ws} role={role} />;
}
