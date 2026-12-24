/** Shell shared by the four SILEOS pages: the permission check, and which connected campus is shown. */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { subscriptionApi } from "@/api/subscription";
import { AccessDenied } from "@/auth/rbac/AccessDenied";
import { usePermission } from "@/auth/rbac/usePermission";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import type { Subscription } from "@/types/subscription";
import { field } from "./format";

export function SubscriptionFrame({ title, subtitle, children }: { title: string; subtitle: string; children: (tenant: Subscription) => React.ReactNode }) {
  const { role, can } = usePermission();
  const allowed = can("administration.plan.manage");
  const [params, setParams] = useSearchParams();
  const tenants = useQuery({ queryKey: ["sileos", "tenants"], queryFn: subscriptionApi.tenants, enabled: allowed });
  if (!allowed) return <AccessDenied permission="administration.plan.manage" />;
  if (tenants.isLoading) return <InfinityTrace label={`Opening ${title}`} fullscreen />;
  const list = tenants.data ?? [];
  const tenant = list.find((t) => String(t.institutionId) === params.get("campus")) ?? list[0];
  return (
    <CampusWorkspaceShell role={role} institutionId={tenant?.institutionId ?? 0} institutionName={tenant?.name ?? "SILEOS"}>
      <div className="min-w-0 space-y-6 px-5 py-5">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-ink-900">{title}</h1>
            <p className="text-sm text-ink-600">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {list.length > 1 ? (
              <select aria-label="Campus" className={field} value={tenant.institutionId} onChange={(e) => setParams({ campus: e.target.value })}>
                {list.map((t) => <option key={t.institutionId} value={t.institutionId}>{t.name}</option>)}
              </select>
            ) : null}
            <Link to="/institutions?new=1" className="rounded-lg border border-ink-900/15 bg-white px-4 py-2 text-sm font-medium">New campus</Link>
          </div>
        </header>
        {tenants.isError ? <p role="alert" className="text-sm text-red-600">The campuses could not be loaded.</p> : null}
        {tenant ? <React.Fragment key={tenant.institutionId}>{children(tenant)}</React.Fragment>
          : tenants.isError ? null : <p className="text-sm text-ink-600">No campus yet. Create the first one.</p>}
      </div>
    </CampusWorkspaceShell>
  );
}
