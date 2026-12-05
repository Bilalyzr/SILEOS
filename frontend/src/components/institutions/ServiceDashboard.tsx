import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { campusDashboardApi, type DashboardBar, type DashboardRole, type DashboardTile } from "@/api/campus-dashboard";
import { CampusOsError, CampusOsLoading } from "./CampusOsPrimitives";

const TONE: Record<DashboardTile["tone"], string> = { neutral: "neutral", green: "success", amber: "warning" };

function Bars({ bar }: { bar: DashboardBar }) {
  // Bars with a capacity fill against it; the others fill against the largest value shown.
  const scale = Math.max(1, ...bar.items.map((item) => item.max ?? item.value));
  return (
    <section className="campus-os-panel" aria-label={bar.title}>
      <header className="campus-os-panel-head">
        <div>
          <h2>{bar.title}</h2>
        </div>
      </header>
      <div className="campus-os-panel-body pt-4">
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
      </div>
    </section>
  );
}

/** The role's own numbers, drawn from the same services as its pages (see campus_metrics.py). */
export function ServiceDashboard({ institutionId, base, role }: { institutionId: number; base: string; role?: DashboardRole }) {
  const query = useQuery({
    queryKey: ["campus-dashboard", institutionId, role ?? "own"],
    queryFn: () => campusDashboardApi.get(institutionId, role),
  });
  if (query.isLoading) return <CampusOsLoading label="Loading your dashboard" />;
  if (query.isError || !query.data) return <CampusOsError message="The dashboard couldn’t be loaded." retry={() => void query.refetch()} />;
  const data = query.data;
  return (
    <div className="campus-os-dashboard" aria-label="Dashboard">
      <div className="campus-os-metric-grid">
        {data.tiles.map((tile) => (
          <article className="campus-os-metric" data-tone={TONE[tile.tone]} key={tile.key}>
            <div className="campus-os-metric-head">
              <span>{tile.label}</span>
            </div>
            <strong>{tile.value}</strong>
            <footer>{tile.detail}</footer>
          </article>
        ))}
      </div>
      {data.bars.map((bar) => (
        <Bars bar={bar} key={bar.key} />
      ))}
      {data.tables.map((table) => (
        <section className="campus-os-panel" aria-label={table.title} key={table.key}>
          <header className="campus-os-panel-head">
            <div>
              <h2>{table.title}</h2>
            </div>
            <Link to={`${base}/${table.href}`}>Open</Link>
          </header>
          <div className="campus-os-panel-body pt-4">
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
          </div>
        </section>
      ))}
    </div>
  );
}
