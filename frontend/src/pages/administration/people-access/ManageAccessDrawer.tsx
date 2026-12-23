/** Slide-over for one account: assignments, effective permissions and the role switcher. */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { peopleAccessApi } from "@/api/people-access";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ROLE_PERMISSIONS } from "@/config/permissions";
import type { AccessAccount } from "@/types/people-access";
import { gridFor, keyOf, title } from "./permissionGrid";
import { RoleSwitcher } from "./RoleSwitcher";
import { PERMISSIONS_KEY, roleLabel, when } from "./shared";

export function ManageAccessDrawer({ account, onClose, onChanged }: { account: AccessAccount | null; onClose: () => void; onChanged: (a: AccessAccount) => void }) {
  const saved = useQuery({ queryKey: PERMISSIONS_KEY, queryFn: peopleAccessApi.permissions, enabled: !!account });
  const off = React.useMemo(() => new Set(account ? saved.data?.[account.role] ?? [] : []), [account, saved.data]);
  const held = account ? ROLE_PERMISSIONS[account.role].filter((key) => !off.has(key)).length : 0;

  return (
    <DetailDrawer open={!!account} title={`Manage access — ${account?.name ?? ""}`} onClose={onClose} wide>
      {account ? (
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-800">{roleLabel(account.role)}</span>
            <StatusBadge status={account.status} />
            <span className="text-xs text-ink-500">{account.email} · last login {when(account.lastLoginAt)}</span>
          </div>
          <section>
            <h3 className="mb-1 font-semibold text-ink-900">Scope</h3>
            {account.memberships.length ? (
              <ul className="space-y-1">
                {account.memberships.map((m) => <li key={m.memberId}>{m.institution} — {m.memberRole}{m.department ? `, ${m.department}` : ""} ({m.status})</li>)}
              </ul>
            ) : <p className="text-ink-600">{account.role === "superadmin" ? "All campuses." : "No campus assigned."}</p>}
          </section>
          <RoleSwitcher key={`${account.userId}-${account.role}`} account={account} onChanged={onChanged} />
          <section>
            <h3 className="mb-1 font-semibold text-ink-900">Effective permissions ({held})</h3>
            {account.role === "superadmin" ? <p className="text-ink-600">Everything.</p> : gridFor(account.role).map((group) => (
              <details key={group.module} className="border-t border-ink-900/5 py-1">
                <summary className="cursor-pointer">{title(group.module)}</summary>
                <ul className="pl-4 text-xs text-ink-600">
                  {group.rows.map((row) => <li key={row.page}>{title(row.page.split(".")[1])}: {row.actions.filter((a) => !off.has(keyOf(row.page, a))).join(", ") || "none"}</li>)}
                </ul>
              </details>
            ))}
          </section>
        </div>
      ) : null}
    </DetailDrawer>
  );
}
