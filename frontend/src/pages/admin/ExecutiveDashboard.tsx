/**
 * /executive/dashboard: the campus admin's home, on the locked 3-band DashboardCanvas.
 *   Band 1  header, period toggle, one CTA, four KPI cards
 *   Band 2  fees vs admissions, capacity rings, attendance trend
 *   Band 3  pending approvals and critical alerts (top five each, no tables)
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { CanvasHeader, DashboardError } from "@/components/analytics/DashboardCanvas";
import { usePermission } from "@/auth/rbac/usePermission";
import { campusOps } from "@/api/campus-admin-ops";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { AccessDenied } from "@/auth/rbac/AccessDenied";
import { hasPermission } from "@/config/permissions";
import type { DashboardPeriod } from "@/types/campus-admin";
import { ActionStrips } from "./components/executive/ActionStrips";
import { AnalyticsBand } from "./components/executive/Bands";
import { KpiRow } from "./components/executive/KpiRow";

const PERIODS: readonly { value: DashboardPeriod; label: string }[] = [
  { value: "today", label: "Today" }, { value: "7d", label: "7D" }, { value: "30d", label: "30D" }, { value: "term", label: "Term" },
];

export default function ExecutiveDashboard() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const [period, setPeriod] = React.useState<DashboardPeriod>("30d");
  const iid = ws?.institutionId;
  const allowed = hasPermission(role, "administration.campussettings.view");
  const query = useQuery({ queryKey: ["executive", iid, period], queryFn: () => campusOps.executive(iid as number, period), enabled: !!iid && allowed, refetchInterval: 120_000 });
  if (loading || !ws) return <InfinityTrace label="Opening the dashboard" fullscreen />;
  if (!allowed) return <AccessDenied permission="administration.campussettings.view" />;
  const year = query.data?.overview.academic_year;
  return (
    <CampusWorkspaceShell role={role} institutionId={ws.institutionId} institutionName={ws.institutionName}>
      <div className="space-y-6 px-5 py-5">
        <CanvasHeader<DashboardPeriod>
          title="Campus Operations" subtitle={`${year ? `Academic Year ${year}` : "No active academic year"} • Live Campus Snapshot`}
          range={period} onRangeChange={setPeriod} rangeOptions={PERIODS} cta={{ label: "Review Approvals", to: "/approvals/desk" }}
        />
        {query.isError ? <DashboardError what="the dashboard" error={query.error} onRetry={() => void query.refetch()} /> : null}
        <KpiRow data={query.data} loading={query.isLoading} />
        <AnalyticsBand data={query.data} loading={query.isLoading} />
        <ActionStrips data={query.data} />
      </div>
    </CampusWorkspaceShell>
  );
}
