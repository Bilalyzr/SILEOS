/**
 * The per-role Campus dashboards (Phase 2 routes, Phase 6 canvas rebuild).
 * Each of the five service/portal accounts renders ONE DashboardCanvas:
 *   Band 1  header + uniform 4-KPI row
 *   Band 2  max 3 charts (trend + comparisons from the role analytics)
 *   Band 3  compact action strips → the dedicated workspace pages
 * Strictly self-scoped: the backend /dashboard endpoint narrows every call.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { institutionApi } from "@/api/institutions";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { AccessDenied } from "@/auth/rbac/AccessDenied";
import { usePermission } from "@/auth/rbac/usePermission";
import { ActionStripCard, AnalyticsGrid, CanvasHeader, ChartTile, ColSpan, DashboardCanvas, DashboardError, DashboardSkeleton, KpiStrip, type CanvasKpi } from "@/components/analytics/DashboardCanvas";
import { CHART_COLORS, TrendAreaChart, FunnelBarChart, DistributionDonutChart, type TimeRange } from "@/components/analytics";
import { hasPermission } from "@/config/permissions";
import { WORKSPACE_BRANCHES } from "@/config/navigation";
import type { CampusRoleKey } from "@/config/roles";
import { DashboardAlerts } from "./DashboardAlerts";
import { CONFIG, ROLE_TO_DASH, pickTile, rupeeSign, type Bar, type DashKey, type Payload, type Trend } from "./campus-dashboard-config";

export function CampusRoleDashboard({ dash }: { dash: DashKey }) {
  const cfg = CONFIG[dash];
  const { role } = usePermission();
  const [rangeRaw, setRangeRaw] = React.useState<"7D" | "30D" | "Term">("30D");
  const days = rangeRaw === "7D" ? 7 : rangeRaw === "30D" ? 30 : 90;
  // YTD maps onto Term for the analytics endpoint (90-day window).
  const setRange = (r: TimeRange) => setRangeRaw(r === "YTD" ? "Term" : r);

  const list = useQuery({ queryKey: ["institutions"], queryFn: institutionApi.list });
  const iid = list.data?.[0]?.id;

  const analytics = useQuery({
    queryKey: ["role-dashboard", iid, cfg.analyticsRole, days],
    queryFn: async () => {
      const params = new URLSearchParams({ days: String(days) });
      if (cfg.analyticsRole) params.set("role", cfg.analyticsRole);
      const res = await apiGet(`/institutions/${iid}/dashboard?${params.toString()}`);
      return res as Payload;
    },
    enabled: !!iid,
  });

  if (list.isLoading) {
    return <DashboardSkeleton label="Opening your campus" />;
  }
  if (list.isError) {
    return <DashboardError what="your campus" error={list.error} onRetry={() => void list.refetch()} />;
  }
  if (!iid) {
    return (
      <AccessDenied message="This account is not a member of a campus yet. Ask your Campus admin to create your ID." />
    );
  }
  // Strict: the dashboard's own permission, plus the role must map to it.
  if (ROLE_TO_DASH[role] !== dash && role !== "superadmin" && role !== "admin") {
    return <AccessDenied permission={cfg.permission} />;
  }
  if (!hasPermission(role as CampusRoleKey, cfg.permission)) {
    return <AccessDenied permission={cfg.permission} />;
  }

  const data = analytics.data ?? {};
  const tiles = data.tiles ?? [];
  // Finance always draws its three chart frames, with an empty state when there is no data.
  const FIN_TRENDS: Trend[] = [{ key: "collection", title: "Fees collected", points: [] }];
  const FIN_BARS: Bar[] = [{ key: "aging", title: "Outstanding by age", items: [] }, { key: "payment_mix", title: "Payments by method", items: [] }];
  const trends = ((data.trends ?? []).length || dash !== "finance" ? (data.trends ?? []) : FIN_TRENDS).slice(0, 2);
  // Finance shows three charts (trend, aging, payment-method split); the others keep one bar.
  const bars = ((data.bars ?? []).length || dash !== "finance" ? (data.bars ?? []) : FIN_BARS).slice(0, dash === "finance" ? 2 : 1);
  const wide = dash === "finance";
  const queue = (data.tables ?? [])[0];
  const approvals = (data.tables ?? []).find((t) => t.key === "pending_approvals");

  const kpis: CanvasKpi[] = cfg.kpis.map(({ match, label }) => {
    const tile = pickTile(tiles, match);
    return tile
      ? {
          label,
          value: rupeeSign(tile.value),
          detail: tile.detail ? rupeeSign(tile.detail) : undefined,
        }
      : { label, value: "0" };
  });

  const branch = WORKSPACE_BRANCHES.find((b) => b.key === cfg.branch);
  const branchItems = branch?.items ?? [];
  const quickLinks = branchItems.filter((item) =>
    hasPermission(role as CampusRoleKey, item.permission),
  );

  const stripRows =
    (queue?.rows ?? []).slice(0, 5).map((cells, i) => {
        const cols = Array.isArray(cells) ? cells : [];
        return {
          id: i,
          primary: String(cols[0] ?? "—"),
          secondary: cols.slice(1, -1).map(String).join(" · ") || undefined,
          status:
            cols.length > 1 ? (
              <span className="text-xs text-slate-500">{String(cols[cols.length - 1])}</span>
            ) : undefined,
        };
  });

  return (
    <CampusWorkspaceShell
      role={role}
      institutionId={iid}
      institutionName={list.data?.[0]?.name ?? "Campus"}
    >
      <DashboardCanvas>
        <CanvasHeader
          title={cfg.title}
          subtitle={cfg.subtitle}
          range={rangeRaw}
          onRangeChange={setRange}
        />
        {dash === "hostel" && <DashboardAlerts alerts={data.alerts ?? []} />}
        <KpiStrip items={kpis} loading={analytics.isLoading} />
        {analytics.isError && (
          <DashboardError what="the dashboard figures" error={analytics.error} onRetry={() => void analytics.refetch()} />
        )}
        <AnalyticsGrid>
          {trends.map((trend) => (
            <ColSpan key={trend.key} span={wide ? 4 : 8}>
              <ChartTile
                title={trend.title}
                loading={analytics.isLoading}
                empty={(trend.points ?? []).length === 0 || (trend.points ?? []).every((p) => p.value === 0)}
                emptyMessage={dash === "finance" ? "No transactions recorded for this period" : "No activity in this period yet."}
              >
                <TrendAreaChart data={trend.points ?? []} color={CHART_COLORS.accent} label={trend.unit ?? "Value"} />
              </ChartTile>
            </ColSpan>
          ))}
          {bars.map((bar) => (
            <ColSpan key={bar.key} span={wide ? 4 : trends.length === 1 ? 12 : 4}>
              <ChartTile
                title={bar.title}
                loading={analytics.isLoading}
                empty={(bar.items ?? []).length === 0 || (bar.items ?? []).every((i) => !i.value)}
                emptyMessage={dash === "finance" ? "No transactions recorded for this period" : "No data for this period yet."}
              >
                {bar.key === "payment_mix" ? (
                  <DistributionDonutChart data={bar.items ?? []} />
                ) : (
                  <FunnelBarChart data={bar.items ?? []} color={CHART_COLORS.navy} />
                )}
              </ChartTile>
            </ColSpan>
          ))}
        </AnalyticsGrid>
        <div className="grid gap-6 lg:grid-cols-2">
          <ActionStripCard
            title={cfg.strip.title}
            items={stripRows}
            viewAllTo={cfg.strip.to}
            emptyMessage="Nothing pending in this queue."
          />
          {dash === "finance" ? (
            <ActionStripCard
              title="Pending approvals"
              items={(approvals?.rows ?? []).slice(0, 5).map((cells, i) => ({
                id: i,
                primary: String(cells[0] ?? "—"),
                secondary: String(cells[1] ?? ""),
                status: <span className="text-xs text-slate-500">{String(cells[2] ?? "")}</span>,
              }))}
              viewAllTo="/finance/scholarships"
              emptyMessage="Nothing is waiting for approval."
            />
          ) : null}
          {dash !== "finance" && quickLinks.length > 0 ? (
            <ActionStripCard
              title="Quick actions"
              items={quickLinks.slice(0, 5).map((item) => ({ id: item.key, primary: item.label }))}
              emptyMessage="No quick actions."
            />
          ) : null}
        </div>
      </DashboardCanvas>
    </CampusWorkspaceShell>
  );
}

async function apiGet(path: string): Promise<unknown> {
  const { api } = await import("@/api/axios");
  const res = await api.get(path);
  return res.data;
}

export const FinanceDashboard = () => <CampusRoleDashboard dash="finance" />;
export const HostelDashboard = () => <CampusRoleDashboard dash="hostel" />;
export const TransportDashboard = () => <CampusRoleDashboard dash="transport" />;
export const StudentPortal = () => <CampusRoleDashboard dash="student" />;
