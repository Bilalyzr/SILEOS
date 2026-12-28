/** Read-only: concessions, mess rebates, deposit and refunds. */
import type { ReactNode } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { ChildMoney } from "./useFeeScope";
import { day, inr } from "./parts";

function Row({ title, detail, amount, status }: { title: string; detail: ReactNode; amount: number; status: string }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <div className="min-w-0"><p className="font-medium text-[#0F172A]">{title}</p><p className="text-xs text-slate-500">{detail}</p></div>
      <span className="flex items-center gap-2 tabular-nums">{inr.format(amount)}<StatusBadge status={status.toLowerCase()} label={status.replace(/_/g, " ").toLowerCase()} /></span>
    </li>
  );
}

function Block({ title, empty, children }: { title: string; empty: boolean; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h4 className="text-sm font-semibold text-[#0F172A]">{title}</h4>
      {empty ? <p className="mt-2 text-sm text-slate-500">Nothing recorded.</p> : <ul className="divide-y divide-slate-100">{children}</ul>}
    </section>
  );
}

export function ReliefTab({ money }: { money: ChildMoney[] }) {
  return (
    <div className="space-y-5">
      {money.map(({ child, statement: s }) => (
        <div key={child.student_id} className="space-y-3">
          <h3 className="font-semibold text-[#0F172A]">{child.name}</h3>
          <Block title="Scholarships and concessions" empty={s.concessions.length === 0}>
            {s.concessions.map((c) => <Row key={c.id} title={c.type.replace(/_/g, " ")} detail={`${day(c.date)} · ${c.reason}`} amount={c.amount} status={c.status} />)}
          </Block>
          <Block title="Hostel mess rebates" empty={s.rebates.length === 0}>
            {s.rebates.map((r) => <Row key={r.id} title={`${day(r.from_date)} – ${day(r.to_date)}`} detail={r.reason} amount={r.credited} status={r.status} />)}
          </Block>
          <Block title="Security deposit and refunds" empty={!s.deposit && s.refunds.length === 0}>
            {s.deposit && <Row title="Hostel security deposit" detail={s.deposit.held ? "Held while the room is allotted" : "Room vacated"} amount={s.deposit.amount} status={s.deposit.held ? "held" : "closed"} />}
            {s.refunds.map((r) => <Row key={r.id} title={`Refund · ${r.type.replace(/_/g, " ").toLowerCase()}`} detail={`${day(r.date)} · ${r.mode.replace(/_/g, " ").toLowerCase()}`} amount={r.amount} status={r.status} />)}
          </Block>
        </div>
      ))}
    </div>
  );
}
