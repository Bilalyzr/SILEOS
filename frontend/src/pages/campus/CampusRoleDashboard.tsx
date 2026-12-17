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
import {
  ActionStripCard,
  AnalyticsGrid,
  CanvasHeader,
  ChartTile,
  ColSpan,
  DashboardError,
  KpiStrip,
  type CanvasKpi,
} from "@/components/analytics/DashboardCanvas";
import { TrendAreaChart, FunnelBarChart, DistributionDonutChart, type TimeRange } from "@/components/analytics";
import { hasPermission, type PermissionKey } from "@/config/permissions";
import { WORKSPACE_BRANCHES } from "@/config/navigation";
import type { CampusRoleKey } from "@/config/roles";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { DashboardAlerts, type DashAlert } from "./DashboardAlerts";

type DashKey = "executive" | "finance" | "hostel" | "transport" | "teacher" | "student";

interface DashConfig {
  /** Role handed to the backend analytics endpoint ("" = the caller's own: owner/admin get the campus-wide view). */
  analyticsRole: string;
  /** The permission this dashboard requires (and the account holds). */
  permission: PermissionKey;
  title: string;
  subtitle: string;
  branch: string;
  /** KPI strip definition (tile-key fragments + display labels). */
  kpis: { match: string[]; label: string }[];
  /** Action strip: title + the workspace page it links to. */
  strip: { title: string; to: string };
}

const CONFIG: Record<DashKey, DashConfig> = {
  executive: {
    analyticsRole: "",
    permission: "administration.campussettings.view",
    title: "Executive dashboard",
    subtitle: "Campus-wide collection, attendance, people and decisions waiting on you.",
    branch: "",
    kpis: [
      { match: ["collection"], label: "Collection rate" },
      { match: ["outstanding"], label: "Outstanding" },
      { match: ["attendance"], label: "Attendance" },
      { match: ["members"], label: "Members" },
    ],
    strip: { title: "Needs your attention", to: "/finance/dues" },
  },
  finance: {
    analyticsRole: "finance",
    permission: "finance.reports.view",
    title: "Finance workspace",
    subtitle: "Fee collection, dues and payment operations for your campus.",
    branch: "finance",
    kpis: [
      { match: ["collected"], label: "Total collected" },
      { match: ["outstanding"], label: "Pending dues" },
      { match: ["receipts", "received"], label: "Today's collection" },
      { match: ["net_surplus"], label: "Net surplus" },
    ],
    strip: { title: "Top overdue accounts", to: "/finance/dues" },
  },
  hostel: {
    analyticsRole: "warden",
    permission: "hostel.blocks.view",
    title: "Hostel workspace",
    subtitle: "Occupancy, out-passes and resident operations.",
    branch: "hostel",
    kpis: [
      { match: ["occupancy", "blocks"], label: "Occupancy" },
      { match: ["passes"], label: "Passes" },
      { match: ["visitors"], label: "Visitors" },
      { match: ["rooms"], label: "Rooms" },
    ],
    strip: { title: "Pending gate passes", to: "/hostel/gate-passes" },
  },
  transport: {
    analyticsRole: "transport",
    permission: "transport.routes.view",
    title: "Transport workspace",
    subtitle: "Routes, boarding and fleet operations.",
    branch: "transport",
    kpis: [
      { match: ["routes"], label: "Routes" },
      { match: ["boarded", "boarding"], label: "Boarded today" },
      { match: ["without", "missing"], label: "Without boarding" },
      { match: ["students"], label: "Students" },
    ],
    strip: { title: "Routes without boarding today", to: "/transport/trip-logs" },
  },
  teacher: {
    analyticsRole: "teacher",
    permission: "courses.courses.view",
    title: "Teacher portal",
    subtitle: "Your teaching day: batches, attendance, grading and progress.",
    branch: "staff",
    kpis: [
      { match: ["classes", "sessions"], label: "Classes" },
      { match: ["attendance"], label: "Attendance" },
      { match: ["grading", "marks"], label: "Grading" },
      { match: ["students", "mentees"], label: "Students" },
    ],
    strip: { title: "Today's schedule", to: "/teacher/academics" },
  },
  student: {
    analyticsRole: "student",
    permission: "academics.timetable.view",
    title: "Student portal",
    subtitle: "Your day: classes, tasks, results and services.",
    branch: "batches",
    kpis: [
      { match: ["attendance"], label: "My attendance" },
      { match: ["tasks", "actions"], label: "Open tasks" },
      { match: ["exams"], label: "Upcoming exams" },
      { match: ["notices"], label: "New notices" },
    ],
    strip: { title: "Today's schedule", to: "/student/academics" },
  },
};

const ROLE_TO_DASH: Record<string, DashKey> = {
  finance: "finance",
  hostel: "hostel",
  manager: "transport",
  camp_teacher: "teacher",
  teacher: "teacher",
  camp_student: "student",
  student: "student",
};

interface Tile {
  key: string;
  label: string;
  value: string;
  detail?: string;
  tone?: string;
}
interface Trend {
  key: string;
  title: string;
  unit?: string;
  points?: { label: string; value: number }[];
}
interface Bar {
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
interface Payload {
  tiles?: Tile[];
  trends?: Trend[];
  bars?: Bar[];
  tables?: QueueTable[];
  alerts?: DashAlert[];
}

/** Match a tile to its KPI slot by key fragments. */
function pickTile(tiles: Tile[], match: string[]): Tile | null {
  for (const frag of match) {
    const tile = tiles.find((t) => t.key.toLowerCase().includes(frag));
    if (tile) return tile;
  }
  return null;
}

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
    return <InfinityTrace label="Opening your campus" fullscreen />;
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
          value: tile.value,
          delta: tile.detail,
          deltaTone: tile.tone === "green" ? "good" : tile.tone === "amber" ? "neutral" : "neutral",
        }
      : { label, value: "0" };
  });

  const branch = WORKSPACE_BRANCHES.find((b) => b.key === cfg.branch);
  const branchItems =
    dash === "executive" ? WORKSPACE_BRANCHES.map((b) => b.items[0]).filter(Boolean) : (branch?.items ?? []);
  const quickLinks = branchItems.filter((item) =>
    hasPermission(role as CampusRoleKey, item.permission),
  );

  // The executive strip lists the decisions waiting (alerts); other roles list their queue.
  const alertRows = (data.alerts ?? []).slice(0, 5).map((a) => ({ id: a.key, primary: a.text }));
  const stripRows = dash === "executive" ? alertRows :
    (queue?.rows ?? []).slice(0, 5).map((cells, i) => {
        const cols = Array.isArray(cells) ? cells : [];
        return {
          id: i,
          primary: String(cols[0] ?? "—"),
          secondary: cols.slice(1, -1).map(String).join(" · ") || undefined,
          status:
            cols.length > 1 ? (
              <span className="text-xs text-ink-500">{String(cols[cols.length - 1])}</span>
            ) : undefined,
        };
  });

  return (
    <CampusWorkspaceShell
      role={role}
      institutionId={iid}
      institutionName={list.data?.[0]?.name ?? "Campus"}
    >
      <div className="space-y-6 px-5 py-5">
        <CanvasHeader
          title={cfg.title}
          subtitle={cfg.subtitle}
          range={rangeRaw}
          onRangeChange={setRange}
        />
        {(dash === "hostel" || dash === "executive") && <DashboardAlerts alerts={data.alerts ?? []} />}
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
                <TrendAreaChart data={trend.points ?? []} color="#ff751f" label={trend.unit ?? "Value"} />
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
                  <FunnelBarChart data={bar.items ?? []} color="#20345b" />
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
                status: <span className="text-xs text-ink-500">{String(cells[2] ?? "")}</span>,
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
      </div>
    </CampusWorkspaceShell>
  );
}

async function apiGet(path: string): Promise<unknown> {
  const { api } = await import("@/api/axios");
  const res = await api.get(path);
  return res.data;
}

export const ExecutiveDashboard = () => <CampusRoleDashboard dash="executive" />;
export const FinanceDashboard = () => <CampusRoleDashboard dash="finance" />;
export const HostelDashboard = () => <CampusRoleDashboard dash="hostel" />;
export const TransportDashboard = () => <CampusRoleDashboard dash="transport" />;
export const TeacherPortal = () => <CampusRoleDashboard dash="teacher" />;
export const StudentPortal = () => <CampusRoleDashboard dash="student" />;
