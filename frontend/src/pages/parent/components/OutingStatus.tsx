/** Where recent passes stand, and the night roll call record. */
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { HostelView } from "@/types/parent";
import { day } from "./parts";
import { passKind } from "./pass-labels";

const TONE: Record<string, string> = { approved: "approved", pending: "pending", rejected: "rejected", checked_out: "pending", checked_in: "done", returned: "done" };
const MARK: Record<string, string> = { present: "done", absent: "rejected", late: "pending", leave: "closed" };

export function OutingStatus({ data }: { data: HostelView }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-[#0F172A]">Outing status</h3>
        {data.passes.length === 0 && <p className="mt-2 text-sm text-slate-500">No gate passes yet.</p>}
        <ul className="divide-y divide-slate-100">
          {data.passes.slice(0, 6).map((p) => (
            <li key={p.id} className="py-2 text-sm text-slate-700">
              <p className="flex flex-wrap items-center justify-between gap-2 font-medium">
                {passKind(p.kind)} · {day(p.leaves_at, "d MMM")}
                <span className="flex gap-1">
                  {p.is_overdue && <StatusBadge status="overdue" label="OVERDUE" />}
                  <StatusBadge status={TONE[p.status] ?? p.status} label={p.status.replace(/_/g, " ")} />
                </span>
              </p>
              <p className="text-xs tabular-nums text-slate-500">
                {[p.actual_out_at && `Checked out ${day(p.actual_out_at, "d MMM, h:mm a")}`, p.actual_in_at && `Checked in ${day(p.actual_in_at, "d MMM, h:mm a")}`,
                  p.guardian_decision === "VERIFIED" ? "Guardian consent given" : p.guardian_decision === "DECLINED" ? `Declined: ${p.guardian_decision_reason}` : ""].filter(Boolean).join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-[#0F172A]">Night roll call</h3>
        {data.roll_calls.length === 0 && <p className="mt-2 text-sm text-slate-500">No roll calls recorded yet.</p>}
        <ul className="divide-y divide-slate-100">
          {data.roll_calls.map((r, i) => (
            <li key={i} className="flex items-center justify-between py-2 text-sm tabular-nums">
              {day(r.date, "EEE, d MMM")} · {r.session.replace(/_/g, " ").toLowerCase()}
              <StatusBadge status={MARK[r.status.toLowerCase()] ?? r.status} label={r.status.toLowerCase().replace(/_/g, " ")} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
