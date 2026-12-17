/** Student self-service: the caller's own scholarships/concessions and refund
 *  status (read-only). The backend returns only the signed-in student's rows. */
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { MyConcession, MyRefund } from "@/services/financeService";
import { formatInr, REFUND_TYPE_LABEL } from "./finance-helpers";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : "—");

function Table({ title, empty, head, children, count }: {
  title: string; empty: string; head: string[]; children: React.ReactNode; count: number;
}) {
  return (
    <section className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
      <h4 className="mb-3 text-sm font-semibold text-ink-900">{title}</h4>
      {count === 0 ? (
        <p className="text-sm text-ink-500">{empty}</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-ink-500">{head.map((h) => <th key={h} className="pb-2 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      )}
    </section>
  );
}

export function MyScholarshipsRefunds({ concessions, refunds }: { concessions: MyConcession[]; refunds: MyRefund[] }) {
  return (
    <div className="space-y-6">
      <Table title="Scholarships & concessions" empty="No scholarship or concession has been recorded for you."
        head={["Type", "Amount", "Reason", "Status", "Date"]} count={concessions.length}>
        {concessions.map((c) => (
          <tr key={c.id} className="border-t border-ink-900/10">
            <td className="py-2">{c.request_type}</td>
            <td className="py-2 tabular-nums">{formatInr(c.amount)}</td>
            <td className="py-2">{c.reason || "—"}</td>
            <td className="py-2"><StatusBadge status={c.status.toLowerCase()} label={c.status} /></td>
            <td className="py-2">{day(c.created_at)}</td>
          </tr>
        ))}
      </Table>
      <Table title="Refunds & security deposit" empty="You have no refund requests."
        head={["Type", "Amount", "Payout", "Status", "Date"]} count={refunds.length}>
        {refunds.map((r) => (
          <tr key={r.id} className="border-t border-ink-900/10">
            <td className="py-2">{REFUND_TYPE_LABEL[r.refund_type] ?? r.refund_type}</td>
            <td className="py-2 tabular-nums">{formatInr(r.amount)}</td>
            <td className="py-2">{r.payout_mode}</td>
            <td className="py-2"><StatusBadge status={r.status.toLowerCase()} label={r.status} /></td>
            <td className="py-2">{day(r.created_at)}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
