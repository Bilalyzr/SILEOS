import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  campusDashboardApi,
  PERIODS,
  type DashboardBar,
  type DashboardFunnel,
  type DashboardTrend,
  type PreviewRole,
} from "@/api/campus-dashboard";
import { CampusOsError, CampusOsLoading, CampusOsMetric, CampusOsPanel as Panel } from "./CampusOsPrimitives";
import { isManager } from "@/utils/campus-roles";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { dashboardRange, localIso, periodLabel } from "@/utils/campus-range";
import { CampusFilterBar, type FilterControl } from "./CampusFilterBar";
import { CampusSavedViews } from "./CampusSavedViews";

function Bars({ bar }: { bar: DashboardBar }) {
  // Bars with a capacity fill against it; the others fill against the largest value shown.
  const scale = Math.max(1, ...bar.items.map((item) => item.max ?? item.value));
  return (
    <Panel title={bar.title}>
      {!bar.items.length && <p className="campus-muted">Nothing to show yet.</p>}
      <ul className="campus-os-bars">
        {bar.items.map((item) => {
          const total = item.max ?? scale;
          const pct = Math.min(100, Math.round((100 * item.value) / total));
          // Only a bar with a real capacity can be "nearly full" or "full".
          const state = item.max ? (item.value >= item.max ? "full" : pct >= 90 ? "high" : "ok") : "ok";
          return (
            <li key={item.label} data-state={state}>
              <div className="campus-os-row-between">
                <span>
                  {item.label}
                  {item.mine && <small> · yours</small>}
                </span>
                <strong>
                  {item.max !== null ? `${item.value} / ${item.max}` : item.value.toLocaleString()}
                  {item.max === null && bar.unit.length === 3 ? ` ${bar.unit}` : ""}
                </strong>
              </div>
              <div className="campus-os-bar" role="img" aria-label={`${item.label}: ${item.value}${item.max !== null ? ` of ${item.max}` : ""}`}>
                <span style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** A line over time: plain SVG, with the values also written out for screen readers. */
function Trend({ trend }: { trend: DashboardTrend }) {
  const width = 320;
  const height = 110;
  const pad = 6;
  const top = Math.max(1, ...trend.points.map((p) => p.value));
  const step = trend.points.length > 1 ? width / (trend.points.length - 1) : 0;
  const scale = Math.max(top, ...(trend.previous ?? []));
  const y = (value: number) => height - pad - (value / scale) * (height - pad * 2);
  const coords = trend.points.map((p, i) => [i * step, y(p.value)] as const);
  const path = coords.map(([x, py], i) => `${i ? "L" : "M"}${x.toFixed(1)},${py.toFixed(1)}`).join(" ");
  const area = coords.length ? `${path} L${coords[coords.length - 1][0].toFixed(1)},${height} L0,${height} Z` : "";
  const last = coords[coords.length - 1];
  const before = trend.previous?.length ? trend.previous.slice(0, trend.points.length) : null;
  const beforePath = before ? before.map((v, i) => `${i ? "L" : "M"}${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(" ") : "";
  const total = trend.points.reduce((sum, p) => sum + p.value, 0);
  const peak = trend.points.reduce((best, p) => (p.value > best.value ? p : best), trend.points[0] ?? { label: "", value: 0 });
  return (
    <Panel title={trend.title}>
      {total === 0 ? (
        <p className="campus-muted">Nothing was collected in this period.</p>
      ) : (
        <>
          <div className="campus-os-spark-total">
            <strong>{total.toLocaleString()}</strong>
            <span>{trend.unit} in total</span>
            {trend.previous_total !== undefined && (
              <span className="campus-os-spark-prev">Previous period: {trend.previous_total.toLocaleString()}{trend.previous_total ? ` (${trend.total! >= trend.previous_total ? "+" : "−"}${Math.abs(Math.round(((trend.total! - trend.previous_total) / trend.previous_total) * 100))}%)` : ""}</span>
            )}
          </div>
          <div className="campus-os-spark-wrap">
          <svg className="campus-os-spark" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${trend.title}: ${total.toLocaleString()} ${trend.unit} in total`} preserveAspectRatio="none">
            <defs>
              <linearGradient id={`spark-${trend.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((g) => (
              <line key={g} x1="0" x2={width} y1={height * g} y2={height * g} className="campus-os-spark-grid" vectorEffect="non-scaling-stroke" />
            ))}
            {beforePath && <path d={beforePath} fill="none" className="campus-os-spark-before" strokeWidth="1.5" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" data-testid="previous-period" />}
            <path d={area} fill={`url(#spark-${trend.key})`} stroke="none" />
            <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {last && <span className="campus-os-spark-dot" style={{ left: `${(last[0] / width) * 100}%`, top: `${(last[1] / height) * 100}%` }} aria-hidden="true" />}
          </div>
          <div className="campus-os-row-between campus-muted campus-os-spark-axis">
            <span>{trend.points[0]?.label}</span>
            <span>Peak {peak.value.toLocaleString()} · {peak.label}</span>
            <span>{trend.points[trend.points.length - 1]?.label}</span>
          </div>
        </>
      )}
    </Panel>
  );
}

function Funnel({ funnel }: { funnel: DashboardFunnel }) {
  const top = Math.max(1, ...funnel.steps.map((step) => step.value));
  return (
    <Panel title={funnel.title}>
      <ol className="campus-os-bars">
        {funnel.steps.map((step) => (
          <li key={step.label}>
            <div className="campus-os-row-between">
              <span>{step.label}</span>
              <strong>
                {step.value}
                <small> · {Math.round((100 * step.value) / top)}%</small>
              </strong>
            </div>
            <div className="campus-os-bar" role="img" aria-label={`${step.label}: ${step.value}`}>
              <span style={{ width: `${Math.round((100 * step.value) / top)}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

const PREVIEWS: { key: PreviewRole | "own"; label: string }[] = [
  { key: "own", label: "Campus" },
  { key: "finance", label: "Finance" },
  { key: "warden", label: "Hostel" },
  { key: "transport", label: "Transport" },
];

/**
 * The signed-in member's own dashboard (see campus_metrics.py). Owner and admin can
 * preview the finance, hostel and transport ones; a guardian can switch child.
 */
const DEFAULTS = { period: "30", view: "own", child: "", compare: "", from: "", to: "" };
const RANGE_PERIODS = ["this_month", "last_month", "custom"];

export function RoleDashboard({ institutionId, base, role }: { institutionId: number; base: string; role?: string }) {
  const filters = useUrlFilters(DEFAULTS);
  const manager = isManager(role);
  // Anything the URL says that this role or the server would not accept falls back to the default.
  const period = (PERIODS as readonly number[]).includes(Number(filters.values.period)) || RANGE_PERIODS.includes(filters.values.period) ? filters.values.period : "30";
  const range = dashboardRange(period, filters.values.from, filters.values.to);
  const days = (PERIODS as readonly number[]).includes(Number(period)) ? Number(period) : 30;
  const customIncomplete = period === "custom" && !range;
  const preview: PreviewRole | "own" = manager && PREVIEWS.some((item) => item.key === filters.values.view) ? (filters.values.view as PreviewRole | "own") : "own";
  const childId = Number(filters.values.child) || undefined;
  const comparing = filters.values.compare === "previous";
  const query = useQuery({
    queryKey: ["campus-dashboard", institutionId, preview, days, range?.start ?? "", range?.end ?? "", childId ?? "first", comparing],
    queryFn: () => campusDashboardApi.get(institutionId, { role: preview === "own" ? undefined : preview, days, studentUserId: childId, compare: comparing, start: range?.start, end: range?.end }),
    // A half-filled custom range asks nothing yet; the page keeps showing the last answer.
    enabled: !customIncomplete,
    placeholderData: (previous) => previous,
  });
  const data = query.data;
  const controls = useMemo<FilterControl[]>(() => {
    const list: FilterControl[] = [];
    if (data?.children && data.children.length > 1) {
      list.push({
        kind: "select",
        key: "child",
        label: "Student",
        options: data.children.map((c, index) => ({ value: index === 0 ? "" : String(c.user_id), label: c.name })),
      });
    }
    list.push({
      kind: "select",
      key: "period",
      label: "Period",
      options: [
        ...PERIODS.map((d) => ({ value: String(d), label: periodLabel(d) })),
        { value: "this_month", label: "This month" },
        { value: "last_month", label: "Last month" },
        { value: "custom", label: "Custom range…" },
      ],
    });
    if (period === "custom") {
      const today = localIso(new Date());
      list.push({ kind: "date", key: "from", label: "From", max: today }, { kind: "date", key: "to", label: "To", max: today });
    }
    // Only the manager and finance dashboards have a trend to compare.
    if (data?.trends?.length) {
      list.push({ kind: "select", key: "compare", label: "Compare", options: [{ value: "", label: "No comparison" }, { value: "previous", label: "Previous period" }] });
    }
    return list;
  }, [data?.children, data?.trends?.length, period]);
  const values = { ...filters.values, compare: comparing ? "previous" : "", period, child: childId && data?.children?.[0]?.user_id !== childId ? String(childId) : "" };
  return (
    <div className="campus-os-dashboard" aria-label="Dashboard">
      {manager && (
        <div className="campus-os-tabs" role="tablist" aria-label="Dashboard">
          {PREVIEWS.map((item) => (
            <button
              type="button"
              role="tab"
              key={item.key}
              aria-selected={preview === item.key}
              className="campus-os-tab"
              onClick={() => filters.set({ view: item.key })}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      <CampusFilterBar controls={controls} values={values} defaults={DEFAULTS} onChange={(patch) => filters.set(patch)} onClear={() => filters.set({ period: DEFAULTS.period, child: "", compare: "", from: "", to: "" })}
        actions={<CampusSavedViews institutionId={institutionId} page="overview" values={values} defaults={DEFAULTS} skip={["view", "child"]} onApply={(patch) => filters.set(patch)} canShare={role === "owner" || role === "admin"} />}
      />
      {query.isLoading && <CampusOsLoading label="Loading your dashboard" />}
      {customIncomplete && <p className="campus-muted" role="status">Choose both dates to see this range.</p>}
      {(query.isError || (!query.isLoading && !data && !customIncomplete)) && <CampusOsError message="The dashboard couldn’t be loaded." retry={() => void query.refetch()} />}
      {data?.empty && <p className="campus-muted">{data.empty}</p>}
      {!!data?.alerts?.length && (
        <section className="campus-os-alerts" aria-label="Needs your attention">
          <ul>
            {data.alerts.map((alert) => (
              <li key={alert.key} data-tone={alert.tone}>
                <Link to={`${base}/${alert.href}`}>
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>{alert.text}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {data && (
        <>
          {!!data.tiles.length && (
            <div className="campus-os-metric-grid">
              {data.tiles.map((tile) => (
                <CampusOsMetric key={tile.key} label={tile.label} value={tile.value} detail={tile.detail} tone={tile.tone} progress={tile.progress} delta={tile.delta} to={tile.href ? `${base}/${tile.href}` : undefined} />
              ))}
            </div>
          )}
          <div className="campus-os-chart-grid">
            {data.trends?.map((trend) => <Trend trend={trend} key={trend.key} />)}
            {data.funnels?.map((funnel) => <Funnel funnel={funnel} key={funnel.key} />)}
            {data.bars.map((bar) => (
              <Bars bar={bar} key={bar.key} />
            ))}
          </div>
          {data.tables.map((table) => (
            <Panel title={table.title} key={table.key} action={<Link to={`${base}/${table.href}`}>Open</Link>}>
              {!table.rows.length ? (
                <p className="campus-muted">{table.empty}</p>
              ) : (
                <div className="campus-table-wrap">
                  <table className="campus-table campus-os-table">
                    <caption className="sr-only">{table.title}</caption>
                    <thead>
                      <tr>
                        {table.columns.map((column) => (
                          <th key={column}>{column}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((row, index) => (
                        <tr key={index}>
                          {row.map((value, cell) => (
                            <td key={cell}>{value}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          ))}
        </>
      )}
    </div>
  );
}
