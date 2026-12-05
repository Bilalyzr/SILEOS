import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  campusDashboardApi,
  PERIODS,
  type DashboardBar,
  type DashboardFunnel,
  type DashboardTile,
  type DashboardTrend,
  type PreviewRole,
} from "@/api/campus-dashboard";
import { CampusOsError, CampusOsLoading } from "./CampusOsPrimitives";
import { isManager } from "@/utils/campus-roles";

const TONE: Record<DashboardTile["tone"], string> = { neutral: "neutral", green: "success", amber: "warning" };

function Tile({ tile }: { tile: DashboardTile }) {
  const progress = tile.progress ?? null;
  return (
    <article className="campus-os-metric" data-tone={TONE[tile.tone]}>
      <div className="campus-os-metric-head">
        <span>{tile.label}</span>
      </div>
      <strong>{tile.value}</strong>
      {progress !== null && (
        <div className="campus-os-bar" role="progressbar" aria-label={tile.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
      )}
      <footer>{tile.detail}</footer>
    </article>
  );
}

function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="campus-os-panel" aria-label={title}>
      <header className="campus-os-panel-head">
        <div>
          <h2>{title}</h2>
        </div>
        {action}
      </header>
      <div className="campus-os-panel-body pt-4">{children}</div>
    </section>
  );
}

function Bars({ bar }: { bar: DashboardBar }) {
  // Bars with a capacity fill against it; the others fill against the largest value shown.
  const scale = Math.max(1, ...bar.items.map((item) => item.max ?? item.value));
  return (
    <Panel title={bar.title}>
      {!bar.items.length && <p className="campus-muted">Nothing to show yet.</p>}
      <ul className="campus-os-bars">
        {bar.items.map((item) => {
          const total = item.max ?? scale;
          return (
            <li key={item.label}>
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
                <span style={{ width: `${Math.min(100, Math.round((100 * item.value) / total))}%` }} />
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
  const height = 90;
  const top = Math.max(1, ...trend.points.map((p) => p.value));
  const step = trend.points.length > 1 ? width / (trend.points.length - 1) : 0;
  const path = trend.points.map((p, i) => `${i ? "L" : "M"}${(i * step).toFixed(1)},${(height - (p.value / top) * (height - 8) - 4).toFixed(1)}`).join(" ");
  const total = trend.points.reduce((sum, p) => sum + p.value, 0);
  return (
    <Panel title={trend.title}>
      {total === 0 ? (
        <p className="campus-muted">Nothing was collected in this period.</p>
      ) : (
        <>
          <svg className="campus-os-trend" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${trend.title}: ${total.toLocaleString()} ${trend.unit} in total`} preserveAspectRatio="none">
            <path d={path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="campus-os-row-between campus-muted">
            <span>{trend.points[0]?.label}</span>
            <strong>
              {total.toLocaleString()} {trend.unit}
            </strong>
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
              <strong>{step.value}</strong>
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
export function RoleDashboard({ institutionId, base, role }: { institutionId: number; base: string; role?: string }) {
  const [days, setDays] = useState<number>(30);
  const [preview, setPreview] = useState<PreviewRole | "own">("own");
  const [child, setChild] = useState<number | undefined>(undefined);
  const query = useQuery({
    queryKey: ["campus-dashboard", institutionId, preview, days, child ?? "first"],
    queryFn: () => campusDashboardApi.get(institutionId, { role: preview === "own" ? undefined : preview, days, studentUserId: child }),
  });
  const data = query.data;
  const manager = isManager(role);
  return (
    <div className="campus-os-dashboard" aria-label="Dashboard">
      <div className="campus-os-dashboard-controls">
        {manager && (
          <div className="campus-os-tabs" role="tablist" aria-label="Dashboard">
            {PREVIEWS.map((item) => (
              <button
                type="button"
                role="tab"
                key={item.key}
                aria-selected={preview === item.key}
                className="campus-os-tab"
                onClick={() => setPreview(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
        {!!data?.children && data.children.length > 1 && (
          <label className="campus-form">
            Student
            <select className="campus-select" aria-label="Student" value={data.child ?? ""} onChange={(e) => setChild(Number(e.target.value))}>
              {data.children.map((c) => (
                <option key={c.user_id} value={c.user_id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="campus-form">
          Period
          <select className="campus-select" aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {PERIODS.map((d) => (
              <option key={d} value={d}>
                {d === 365 ? "Last year" : `Last ${d} days`}
              </option>
            ))}
          </select>
        </label>
      </div>
      {query.isLoading && <CampusOsLoading label="Loading your dashboard" />}
      {(query.isError || (!query.isLoading && !data)) && <CampusOsError message="The dashboard couldn’t be loaded." retry={() => void query.refetch()} />}
      {data?.empty && <p className="campus-muted">{data.empty}</p>}
      {data && (
        <>
          {!!data.tiles.length && (
            <div className="campus-os-metric-grid">
              {data.tiles.map((tile) => (
                <Tile tile={tile} key={tile.key} />
              ))}
            </div>
          )}
          {data.trends?.map((trend) => <Trend trend={trend} key={trend.key} />)}
          {data.funnels?.map((funnel) => <Funnel funnel={funnel} key={funnel.key} />)}
          {data.bars.map((bar) => (
            <Bars bar={bar} key={bar.key} />
          ))}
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
