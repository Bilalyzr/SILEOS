/** Columns of the accounts table. */
import { Ban, Eye, LogOut, RotateCcw } from "lucide-react";
import type { DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { AccessAccount } from "@/types/people-access";
import { initials, roleLabel, when } from "./shared";
import type { AccountAction } from "./useAccountActions";

const ICON = "rounded-lg p-2 transition-colors hover:bg-ink-900/5 disabled:opacity-30";

interface Options {
  myId?: number;
  onManage: (account: AccessAccount) => void;
  onAction: (action: AccountAction, account: AccessAccount) => void;
}

const scopeOf = (a: AccessAccount) =>
  a.role === "superadmin" ? "All campuses" : a.memberships.map((m) => [m.institution, m.department].filter(Boolean).join(" · ")).join(", ") || "Not assigned";

export function accountColumns({ myId, onManage, onAction }: Options): DataTableColumn<AccessAccount>[] {
  return [
    { key: "name", header: "Account", searchValue: (a) => `${a.name} ${a.email}`, render: (a) => (
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink-900 text-sm font-semibold text-white">{initials(a.name)}</span>
        <span><span className="block font-medium text-ink-900">{a.name}</span><span className="block text-xs text-ink-500">{a.email}</span></span>
      </div>
    ) },
    { key: "role", header: "Role", render: (a) => <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-800">{roleLabel(a.role)}</span> },
    { key: "scope", header: "Workspace scope", searchValue: scopeOf, render: (a) => <span className="text-xs">{scopeOf(a)}</span> },
    { key: "lastLoginAt", header: "Last login", render: (a) => <span className="text-xs">{when(a.lastLoginAt)}</span> },
    { key: "status", header: "Status", render: (a) => <StatusBadge status={a.status} /> },
    { key: "actions", header: "", render: (a) => {
      const self = a.userId === myId;
      const active = a.status === "active";
      const viewable = !self && active && a.role !== "superadmin" && a.role !== "admin";
      return (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" className={ICON} disabled={!viewable} title="View as" aria-label={`View as ${a.name}`} onClick={() => onAction("viewAs", a)}><Eye size={15} /></button>
          <button type="button" className={ICON} disabled={self} title="Force logout" aria-label={`Force logout ${a.name}`} onClick={() => onAction("logout", a)}><LogOut size={15} /></button>
          <button type="button" className={`${ICON} ${active ? "text-red-600" : "text-green-600"}`} disabled={self} title={active ? "Suspend" : "Restore"}
            aria-label={`${active ? "Suspend" : "Restore"} ${a.name}`} onClick={() => onAction(active ? "suspend" : "restore", a)}>
            {active ? <Ban size={15} /> : <RotateCcw size={15} />}
          </button>
          <button type="button" className="rounded-md border border-ink-900/10 px-2.5 py-1 text-xs font-medium text-ink-700 hover:bg-ink-900/5" onClick={() => onManage(a)}>Manage Access</button>
        </div>
      );
    } },
  ];
}
