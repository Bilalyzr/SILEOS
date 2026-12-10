/**
 * DashboardAnalytics (Phase 6): renders the backend's per-role analytics
 * payload — GET /institutions/{id}/dashboard?role=&days= — as KPI cards,
 * trend charts with the 7D/30D/Term/YTD selector, comparison funnels and
 * actionable queue tables. Every role dashboard (and the executive view)
 * renders this with its own role, so all seven accounts get live charts from
 * real data.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChartCard,
  FunnelBarChart,
  KpiCard,
  TrendAreaChart,
  TIME_RANGES,
  RANGE_DAYS,
  type TimeRange,
} from "./index";
import { DataTable } from "@/components/shared/DataTable";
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
  empty?: string;
}
interface DashboardPayload {
  tiles?: Tile[];
  bars?: Bars[];
  trends?: Trend[];
  funnels?: Funnel[];
  tables?: QueueTable[];
}

const TONE_ICON: Record<string, string> = {
  green: "●",
  amber: "▲",
  neutral: "",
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
  const [range, setRange] = React.useState<TimeRange>("30D");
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
  const trends = data.trends ?? [];
  const bars = data.bars ?? [];
  const funnels = data.funnels ?? [];
  const tables = data.tables ?? [];

  return (
    <section className="space-y-4" data-testid="dashboard-analytics" aria-label={title}>
      {/* KPI cards */}
      {tiles.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((tile) => (
            <KpiCard
              key={tile.key}
              label={tile.label}
              value={tile.value}
              loading={query.isLoading}
              delta={tile.detail}
              deltaTone={tile.tone === "green" ? "good" : tile.tone === "amber" ? "neutral" : "neutral"}
              icon={TONE_ICON[tile.tone ?? ""] || undefined}
            />
          ))}
        </div>
      ) : null}

      {/* Trend charts with range selector */}
      {trends.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {trends.map((trend) => {
            const points = trend.points ?? [];
            return (
              <ChartCard
                key={trend.key}
                title={trend.title}
                rangeSelector
                range={range}
                onRangeChange={setRange}
                loading={query.isLoading}
                empty={points.length === 0 || points.every((p) => p.value === 0)}
                emptyMessage="No activity in this period yet."
              >
                <TrendAreaChart
                  data={points}
                  label={trend.unit ?? "Value"}
                  color={CHART_COLOR_FOR(trend.key)}
                />
              </ChartCard>
            );
          })}
        </div>
      ) : null}

      {/* Comparison / distribution charts */}
      {(bars.length > 0 || funnels.length > 0) && (
        <div className="grid gap-3 lg:grid-cols-2">
          {bars.map((bar) => (
            <ChartCard
              key={bar.key}
              title={bar.title}
              subtitle={bar.unit}
              loading={query.isLoading}
              empty={(bar.items ?? []).length === 0}
              emptyMessage="No data yet."
            >
              <FunnelBarChart data={bar.items ?? []} />
            </ChartCard>
          ))}
          {funnels.map((funnel) => (
            <ChartCard
              key={funnel.key}
              title={funnel.title}
              loading={query.isLoading}
              empty={(funnel.items ?? []).length === 0}
              emptyMessage="No data yet."
            >
              <FunnelBarChart data={funnel.items ?? []} />
            </ChartCard>
          ))}
        </div>
      )}

      {/* Actionable queues */}
      {tables.map((table) => (
        <div key={table.key} className="rounded-xl border border-ink-900/10 bg-limestone-50 p-4">
          <h3 className="mb-2 text-sm font-semibold text-ink-900">{table.title}</h3>
          <DataTable
            rows={(table.rows ?? []).map((cells, i) => ({
              id: i,
              cells,
            }))}
            loading={query.isLoading}
            rowKey={(r: { id: number }) => r.id}
            emptyTitle={table.empty ?? "Nothing pending"}
            columns={
              table.columns.map((col, idx) => ({
                key: `c${idx}`,
                header: col,
                render: (r: { cells: unknown[] }) => String(r.cells[idx] ?? ""),
              })) as never
            }
          />
        </div>
      ))}
    </section>
  );
}

function CHART_COLOR_FOR(key: string): string {
  if (key.includes("collect") || key.includes("fee")) return "#ff751f";
  if (key.includes("attendance")) return "#3d8b5f";
  if (key.includes("cost") || key.includes("due")) return "#c0392b";
  return "#454c58";
}

// TIME_RANGES re-export keeps the selector import surface stable for pages
// that want to drive the range externally later.
export { TIME_RANGES };
