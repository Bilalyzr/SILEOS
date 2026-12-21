import { Link } from "react-router-dom";
import { ActionStripCard } from "@/components/analytics/DashboardCanvas";
import type { AdminDashboard } from "@/types/campus-admin";
import { rupees } from "./format";

const TONE = { red: "bg-rose-100 text-rose-800", amber: "bg-amber-100 text-amber-800" } as const;
const MONEY = new Set(["concession", "refund", "expense"]);

/** Band 3. Two lightweight cards, five rows at most each, and no tables: the full queues live on their own desks. */
export function ActionStrips({ data }: { data: AdminDashboard | undefined }) {
  const approvals = (data?.top_approvals ?? []).slice(0, 5).map((a) => ({
    id: a.key, primary: a.title, secondary: `${a.requested_by || "Finance office"}${MONEY.has(a.kind) ? ` · ${rupees(a.amount)}` : ""}`,
    status: <span className="rounded-full bg-limestone-200 px-2 py-0.5 text-xs text-ink-700">{a.module}</span>,
    action: <Link to="/approvals/desk" className="text-xs font-medium text-copper-600 hover:underline">Review →</Link>,
  }));
  const alerts = (data?.top_alerts ?? []).slice(0, 5).map((a) => ({
    id: a.key, primary: a.text,
    status: <span className={`rounded-full px-2 py-0.5 text-xs ${TONE[a.tone]}`}>{a.tone === "red" ? "Urgent" : "Watch"}</span>,
    action: <Link to={a.href} className="text-xs font-medium text-copper-600 hover:underline">Open →</Link>,
  }));
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ActionStripCard title="Pending Maker-Checker Approvals" items={approvals} viewAllTo="/approvals/desk" emptyMessage="Nothing is waiting for your decision." />
      <ActionStripCard title="Critical Campus Alerts" items={alerts} emptyMessage="No critical alerts. Fees, fleet, gate passes and attendance are all in order." />
    </div>
  );
}
