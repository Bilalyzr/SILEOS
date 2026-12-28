/** Everything still to pay, with Pay Now on the rows that can be paid online. */
import { useState } from "react";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import type { ChildMoney } from "./useFeeScope";
import { feeRows, type FeeRow } from "./fee-rows";
import { PayModal } from "./PayModal";
import { usePayment } from "./usePayment";
import { day, inr } from "./parts";

export function PendingFeesTab({ money }: { money: ChildMoney[] }) {
  const rows = money.flatMap((m) => feeRows(m.child, m.fees));
  const [choice, setChoice] = useState<FeeRow | null>(null);
  const { pay, busy, notice } = usePayment();
  return (
    <div className="space-y-3">
      {notice && (
        <p role={notice.ok ? "status" : "alert"} className={`rounded-xl border p-3 text-sm ${notice.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
          {notice.text}{" "}
          {notice.recheck && <button type="button" className="font-semibold underline" onClick={notice.recheck}>Check payment status</button>}
        </p>
      )}
      <DataTable
        rows={rows}
        rowKey={(r) => r.key}
        searchKeys={["item", "head"]}
        emptyTitle="Nothing to pay"
        columns={[
          { key: "child", header: "Child", render: (r) => r.child.name },
          { key: "head", header: "Fee head" },
          { key: "item", header: "Item" },
          { key: "dueOn", header: "Due date", className: "tabular-nums", render: (r) => <>{day(r.dueOn)} {r.overdue && <StatusBadge status="overdue" label="Overdue" />}</> },
          { key: "balance", header: "Balance due", className: "tabular-nums", render: (r) => inr.format(r.balance) },
          {
            key: "pay", header: "", render: (r) =>
              r.pay ? <Button size="sm" disabled={busy} onClick={() => setChoice(r)}>Pay Now</Button> : <span className="text-xs text-slate-500">{r.why}</span>,
          },
        ]}
      />
      <PayModal row={choice} onClose={() => setChoice(null)} onPay={(r, amount) => void pay(r, amount)} />
    </div>
  );
}
