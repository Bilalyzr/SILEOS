import { LINKS, NODES } from "./chart-data";

/** A faint star chart of "known" routes behind the scene. "lost": a gap marks the missing page. "down": the links go dim. "ok": they relight. */
export function ConstellationChart({ variant = "lost" }: { variant?: "lost" | "down" | "ok" }) {
  return (
    <svg className={`cx-chart is-${variant}`} viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="0.8">
        {LINKS.map(([a, b], i) => (
          <line key={i} className="cx-link" pathLength={1} style={{ animationDelay: `${0.5 + i * 0.14}s` }} x1={NODES[a][0]} y1={NODES[a][1]} x2={NODES[b][0]} y2={NODES[b][1]} />
        ))}
        <circle className="cx-void" cx="500" cy="280" r="46" strokeDasharray="3 7" />
      </g>
      <g fill="currentColor">
        {NODES.map(([cx, cy], i) => <circle key={i} className="cx-node" style={{ animationDelay: `${0.4 + i * 0.12}s` }} cx={cx} cy={cy} r="2.4" />)}
      </g>
    </svg>
  );
}
