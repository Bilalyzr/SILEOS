/** /hostel/dashboard: Hostel Operations on the locked 3-band canvas. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { hostelApi } from "@/api/campus-hostel";
import { usePermission } from "@/auth/rbac/usePermission";
import { ActionStripCard, AnalyticsGrid, CanvasHeader, ChartTile, ColSpan, DashboardCanvas, KpiStrip } from "@/components/analytics/DashboardCanvas";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { hasPermission } from "@/config/permissions";
import { WorkspaceFrame, useWorkspace, type WorkspaceContext } from "@/pages/campus/workspace-helpers";
import type { CampusRoleKey } from "@/config/roles";
import { useRefreshHostel } from "./hostel-queries";
import { PERIOD_DAYS, PERIOD_OPTIONS, hasBeds, hasTrend, kpisFrom, type Period } from "./dashboard-helpers";
import { AttendanceTrendChart } from "./components/AttendanceTrendChart";
import { BedStatusDonut } from "./components/BedStatusDonut";
import { BlockBedsChart } from "./components/BlockBedsChart";
import { PassQueueCard } from "./components/PassQueueCard";
import { TicketsStripCard } from "./components/TicketsStripCard";

function Page({ ws, role }: { ws: WorkspaceContext; role: CampusRoleKey }) {
  const iid = ws.institutionId;
  const { can } = usePermission();
  const [period, setPeriod] = useState<Period>("7D");
  const days = PERIOD_DAYS[period];
  const dash = useQuery({ queryKey: ["hostel", "dashboard", iid, days], queryFn: () => hostelApi.dashboard(iid, days), refetchInterval: 60_000 });
  const refresh = useRefreshHostel(iid);
  const d = dash.data;
  const cta = can("hostel.rollcall.mark") ? { label: "Start roll call", to: "/hostel/roll-call" } : { label: "+ Allocate bed", to: "/hostel/allocation" };
  return (
    <CampusWorkspaceShell role={role} institutionId={iid} institutionName={ws.institutionName}>
      <DashboardCanvas>
        <CanvasHeader<Period> title="Hostel Operations" subtitle="Beds, attendance, outings and maintenance across your blocks." range={period} onRangeChange={setPeriod} rangeOptions={PERIOD_OPTIONS} cta={cta} />
        {dash.isError && <CampusOsError message="The dashboard could not be loaded." retry={() => void dash.refetch()} />}
        <KpiStrip items={d ? kpisFrom(d) : []} loading={dash.isLoading} />
        <AnalyticsGrid>
          <ColSpan span={8}>
            <ChartTile title="Block-wise bed occupancy" loading={dash.isLoading} empty={!!d && !hasBeds(d)} emptyMessage="No beds yet. Add blocks and rooms first.">
              <BlockBedsChart blocks={d?.blocks ?? []} />
            </ChartTile>
          </ColSpan>
          <ColSpan span={4}>
            <ChartTile title="Overall bed status" loading={dash.isLoading} empty={!!d && !hasBeds(d)} emptyMessage="No beds yet.">
              <BedStatusDonut occupancy={d?.occupancy ?? { occupied: 0, beds: 0, pct: null, available: 0, maintenance: 0, reserved: 0 }} />
            </ChartTile>
          </ColSpan>
          <ColSpan span={12}>
            <ChartTile title={`Night roll call and mess headcount, last ${d?.trend.length ?? 7} days`} loading={dash.isLoading} empty={!!d && !hasTrend(d)} emptyMessage="No roll calls or meals in this period yet.">
              <AttendanceTrendChart trend={d?.trend ?? []} />
            </ChartTile>
          </ColSpan>
        </AnalyticsGrid>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {d ? <PassQueueCard iid={iid} rows={d.pass_queue} onChanged={refresh} /> : <ActionStripCard title="Pending gate passes & overdue returns" items={[]} emptyMessage="Loading…" />}
          {d ? <TicketsStripCard rows={d.tickets} /> : <ActionStripCard title="Urgent maintenance tickets" items={[]} emptyMessage="Loading…" />}
        </div>
      </DashboardCanvas>
    </CampusWorkspaceShell>
  );
}

export function HostelDashboard() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  if (!ws || loading || !hasPermission(role, "hostel.blocks.view")) return <WorkspaceFrame role={role} ws={ws} loading={loading || !ws} permission="hostel.blocks.view" title="Hostel operations">{null}</WorkspaceFrame>;
  return <Page ws={ws} role={role} />;
}
