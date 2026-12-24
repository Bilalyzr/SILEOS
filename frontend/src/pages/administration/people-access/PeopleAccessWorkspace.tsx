/** /administration/people-access — thin shell; the tab is kept in ?tab=. */
import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { usePermission } from "@/auth/rbac/usePermission";
import { useWorkspace, WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import type { AccessAccount } from "@/types/people-access";
import { AccessAuditTab } from "./AccessAuditTab";
import { ActiveSessionsTab } from "./ActiveSessionsTab";
import { InvitationsTab } from "./InvitationsTab";
import { ManageAccessDrawer } from "./ManageAccessDrawer";
import { RolesPermissionsTab } from "./RolesPermissionsTab";
import { UsersAccountsTab } from "./UsersAccountsTab";

const TABS = [["users", "Users & Accounts"], ["roles", "Roles & Permissions"], ["invites", "Invitations"], ["sessions", "Active Sessions"], ["audit", "Access Audit"]] as const;
type Tab = (typeof TABS)[number][0];

export function PeopleAccessWorkspace() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find(([key]) => key === params.get("tab"))?.[0] ?? "users";
  const [managed, setManaged] = React.useState<AccessAccount | null>(null);

  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission="administration.rolematrix.manage"
      title="People & Access" subtitle={`Accounts, roles, invitations and sessions ${role === "superadmin" ? "across every campus" : "on your campus"}.`}>
      <nav role="tablist" className="flex flex-wrap gap-1 border-b border-ink-900/10">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setParams({ tab: key }, { replace: true })}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === key ? "border-orange-500 font-semibold text-ink-900" : "border-transparent text-ink-600"}`}>
            {label}
          </button>
        ))}
      </nav>
      <div role="tabpanel">
        {tab === "users" ? <UsersAccountsTab onManage={setManaged} />
          : tab === "roles" ? <RolesPermissionsTab />
          : tab === "invites" ? <InvitationsTab />
          : tab === "sessions" ? <ActiveSessionsTab />
          : <AccessAuditTab />}
      </div>
      <ManageAccessDrawer account={managed} onClose={() => setManaged(null)} onChanged={setManaged} />
    </WorkspaceFrame>
  );
}
