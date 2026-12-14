import { Link } from "react-router-dom";

export interface DashAlert {
  key: string;
  tone: string;
  text: string;
  href?: string;
}

/** Where a hostel alert takes the warden in Campus OS. Unknown alerts show without a link. */
const ROUTES: Record<string, string> = {
  absent_unexcused: "/hostel/roll-call",
  late_returns: "/hostel/gate-passes",
};

/** Things that need doing now, from the dashboard payload. Red is urgent, amber is soon. */
export function DashboardAlerts({ alerts }: { alerts: readonly DashAlert[] }) {
  if (alerts.length === 0) return null;
  return (
    <ul aria-label="Alerts" className="space-y-2">
      {alerts.map((alert) => {
        const to = ROUTES[alert.key];
        const tone = alert.tone === "red" ? "border-rose-300 bg-rose-50 text-rose-800" : "border-amber-300 bg-amber-50 text-amber-900";
        return (
          <li key={alert.key} role="alert" className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm font-medium ${tone}`}>
            <span>{alert.text}</span>
            {to && <Link to={to} className="shrink-0 underline">Open</Link>}
          </li>
        );
      })}
    </ul>
  );
}
