/** /superadmin/dashboard for the Campus Superadmin: header and KPIs, charts, then two short lists. */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";
import { governanceApi } from "@/api/governance";
import { usePermission } from "@/auth/rbac/usePermission";
import { AnalyticsGrid, CanvasHeader, ColSpan, DashboardError, KpiStrip } from "@/components/analytics/DashboardCanvas";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import type { DashboardRange } from "@/types/governance";
import { ActionStrips } from "./ActionStrips";
import { CapacityDonut } from "./CapacityDonut";
import { buildKpis, RANGE_OPTIONS } from "./kpis";
import { ModuleVolume } from "./ModuleVolume";
import { TrendChart } from "./TrendChart";

export function CommandDashboard() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const [range, setRange] = React.useState<DashboardRange>("30d");
  const query = useQuery({ queryKey: ["gov", "dashboard", range], queryFn: () => governanceApi.dashboard(range), enabled: !!ws, refetchInterval: 60_000 });

  if (loading) return <InfinityTrace label="Opening Superadmin Command" fullscreen />;
  if (!ws) return <Navigate to="/institutions" replace />; // nothing to report until a campus exists
  const data = query.data;
  return (
    <CampusWorkspaceShell role={role} institutionId={ws.institutionId} institutionName={ws.institutionName}>
      <div className="space-y-6 px-5 py-5">
        <CanvasHeader title="Superadmin Command" subtitle="Institution Governance • Live Platform Telemetry" range={range} onRangeChange={setRange}
          rangeOptions={RANGE_OPTIONS} cta={{ label: "People & Access", to: "/administration/people-access" }} />
        {query.isError ? <DashboardError what="the command dashboard" error={query.error} onRetry={() => void query.refetch()} /> : (
          <>
            <KpiStrip items={buildKpis(data, range)} loading={query.isLoading} />
            <AnalyticsGrid>
              <ColSpan span={8}><TrendChart data={data} loading={query.isLoading} /></ColSpan>
              <ColSpan span={4}><CapacityDonut data={data} loading={query.isLoading} /></ColSpan>
              <ColSpan span={12}><ModuleVolume data={data} loading={query.isLoading} /></ColSpan>
            </AnalyticsGrid>
            <ActionStrips data={data} />
          </>
        )}
      </div>
    </CampusWorkspaceShell>
  );
}
