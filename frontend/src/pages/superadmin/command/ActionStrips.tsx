/** Five rows each at most; the full lists live on their own pages. */
import { Link } from "react-router-dom";
import { ActionStripCard } from "@/components/analytics/DashboardCanvas";
import { Pill } from "@/pages/administration/components/ui";
import { when } from "@/pages/administration/people-access/shared";
import type { SuperadminDashboard } from "@/types/governance";

const TONE = { INFO: "plain", WARNING: "warn", CRITICAL: "bad" } as const;

export function ActionStrips({ data }: { data?: SuperadminDashboard }) {
  return (
    <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
      <ActionStripCard title="Recent Critical Audit & RBAC Events" viewAllTo="/administration/audit-logs" viewAllLabel="Full audit log →"
        emptyMessage="No critical or role events recorded."
        items={(data?.events ?? []).map((e) => ({ id: e.id, primary: `${e.actorName || "System"} · ${e.action}`, secondary: when(e.createdAt, "—"),
          status: <Pill tone={TONE[e.severity]}>{e.severity}</Pill> }))} />
      <ActionStripCard title="System Health, Quota & Integration Alerts" viewAllTo="/administration/trust-integrations" viewAllLabel="Manage →"
        emptyMessage="Nothing needs attention."
        items={(data?.alerts ?? []).map((a) => ({ id: a.id, primary: a.title, status: <Pill tone={TONE[a.severity]}>{a.severity}</Pill>,
          action: <Link to={a.link} className="text-xs underline">Manage</Link> }))} />
    </div>
  );
}
