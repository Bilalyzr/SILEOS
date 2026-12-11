/**
 * DashboardAnalytics (Phase: dashboard rebuild) — renders the backend's
 * per-role analytics payload — GET /institutions/{id}/dashboard?role=&days= —
 * through the locked DashboardCanvas bands:
 *
 *   Band 1  uniform 4-KPI strip (first four analytics tiles)
 *   Band 2  max 3 charts: first trend as the 8-col primary area, remaining
 *           trends/bars/funnels as 4-col comparisons
 *   Band 3  actionable queue tables as compact top-5 strips
 *
 * Used by every role dashboard (finance/hostel/transport via CampusRoleDashboard,
 * teacher/student portals) and the executive overview for owner/admin.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AnalyticsGrid,
  ActionStripCard,
  ChartTile,
  ColSpan,
  KpiStrip,
  type CanvasKpi,
} from "./DashboardCanvas";
import { TrendAreaChart, FunnelBarChart } from "./index";
import { TIME_RANGES, RANGE_DAYS, type TimeRange } from "./index";
import { api } from "@/api/axios";

interface Tile {
  key: string;
  label: string;
  value: string;
  detail?: string;
  tone?: string;
}
interface Bars {
  key: string;
  title: string;
  unit?: string;
  items?: { label: string; value: number }[];
}
interface Trend {
  key: string;
  title: string;
  unit?: string;
  points?: { label: string; value: number }[];
}
interface Funnel {
  key: string;
  title: string;
  items?: { label: string; value: number }[];
}
interface QueueTable {
  key: string;
  title: string;
  columns: string[];
  rows: unknown[][];
  href?: string;
  empty?: string;
}
interface DashboardPayload {
  tiles?: Tile[];
  bars?: Bars[];
  trends?: Trend[];
  funnels?: Funnel[];
  tables?: QueueTable[];
}

const TONE_TONE: Record<string, "good" | "bad" | "neutral"> = {
  green: "good",
  amber: "neutral",
  neutral: "neutral",
};

export function DashboardAnalytics({
  institutionId,
  role,
  title = "Analytics",
}: {
  institutionId: number;
  /** Optional role override (the service-role dashboards). */
  role?: string;
  title?: string;
}) {
  const [range] = React.useState<TimeRange>("30D");
  const days = RANGE_DAYS[range];

  const query = useQuery({
    queryKey: ["campus-dashboard", institutionId, role ?? "", days],
    queryFn: async () => {
      const params = new URLSearchParams({ days: String(days) });
      if (role) params.set("role", role);
      const res = await api.get(`/institutions/${institutionId}/dashboard?${params.toString()}`);
      return res.data as DashboardPayload;
    },
    enabled: institutionId > 0,
  });

  const data = query.data ?? {};
  const tiles = data.tiles ?? [];
  const trends = React.useMemo(() => (data.trends ?? []).slice(0, 2), [data.trends]);
  const bars = React.useMemo(() => (data.bars ?? []).slice(0, 1), [data.bars]);
  const funnels = React.useMemo(() => (data.funnels ?? []).slice(0, 1), [data.funnels]);
  const tables = data.tables ?? [];

  // KPI strip: first four analytics tiles.
  const kpis: CanvasKpi[] = tiles.slice(0, 4).map((tile) => ({
    label: tile.label,
    value: tile.value,
    delta: tile.detail,
    deltaTone: TONE_TONE[tile.tone ?? "neutral"] ?? "neutral",
  }));

  return (
    <section className="space-y-6" data-testid="dashboard-analytics" aria-label={title}>
      {/* Band 1 — KPI strip */}
      <KpiStrip items={kpis} loading={query.isLoading} />

      {/* Band 2 — charts: first trend 8-col, next comparison 4-col, extras stacked */}
      <AnalyticsGrid>
        {trends.map((trend, idx) => (
          <ColSpan key={trend.key} span={idx === 0 ? 8 : 4}>
            <ChartTile
              title={trend.title}
              loading={query.isLoading}
              empty={(trend.points ?? []).length === 0}
              emptyMessage="No activity in this period yet."
            >
              <TrendAreaChart
                data={trend.points ?? []}
                color={idx === 0 ? "#f97316" : "#20345b"}
                label={trend.unit ?? "Value"}
              />
            </ChartTile>
          </ColSpan>
        ))}
        {bars.map((bar) => (
          <ColSpan key={bar.key} span={trends.length === 0 ? 12 : 4}>
            <ChartTile
              title={bar.title}
              loading={query.isLoading}
              empty={(bar.items ?? []).length === 0}
              emptyMessage="No data for this period yet."
            >
              <FunnelBarChart data={bar.items ?? []} color="#20345b" />
            </ChartTile>
          </ColSpan>
        ))}
        {funnels.map((funnel) => (
          <ColSpan key={funnel.key} span={trends.length === 0 ? 12 : 4}>
            <ChartTile
              title={funnel.title}
              loading={query.isLoading}
              empty={(funnel.items ?? []).length === 0}
              emptyMessage="No data for this period yet."
            >
              <FunnelBarChart data={funnel.items ?? []} color="#f97316" />
            </ChartTile>
          </ColSpan>
        ))}
      </AnalyticsGrid>

      {/* Band 3 — actionable queues as compact top-5 strips */}
      {tables.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {tables.map((table) => {
            const rows = (table.rows ?? []).slice(0, 5).map((cells, i) => {
              const cols = Array.isArray(cells) ? cells : [];
              return {
                id: i,
                primary: String(cols[0] ?? "—"),
                secondary: cols.slice(1).map(String).join(" · ") || undefined,
              };
            });
            return (
              <ActionStripCard
                key={table.key}
                title={table.title}
                items={rows}
                emptyMessage={table.empty ?? "Nothing pending."}
              />
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

/** Selector re-export for pages that compose their own header band. */
export { TIME_RANGES };
