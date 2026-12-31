/** Official receipts with view and print, then the ledger oldest first. */
import { useState } from "react";
import { DataTable } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import type { ParentChild, ReceiptRow } from "@/types/parent";
import type { ChildMoney } from "./useFeeScope";
import { LedgerTable } from "./LedgerTable";
import { PrintDialog } from "./PrintDialog";
import { day, inr } from "./parts";

type Row = ReceiptRow & { child: ParentChild };

export function ReceiptsTab({ money }: { money: ChildMoney[] }) {
  const rows: Row[] = money.flatMap((m) => m.statement.receipts.map((r) => ({ ...r, child: m.child })));
  const [open, setOpen] = useState<Row | null>(null);
  return (
    <div className="space-y-6">
      <DataTable
        rows={rows}
        rowKey={(r) => `${r.kind}-${r.id}`}
        searchKeys={["number", "head"]}
        emptyTitle="No receipts yet"
        columns={[
          { key: "number", header: "Receipt" },
          { key: "child", header: "Child", render: (r) => r.child.name },
          { key: "date", header: "Date", className: "tabular-nums", render: (r) => day(r.date) },
          { key: "head", header: "For" },
          { key: "amount", header: "Amount", className: "tabular-nums", render: (r) => inr.format(r.amount) },
          { key: "mode", header: "Mode", render: (r) => r.mode.replace(/_/g, " ") },
          { key: "view", header: "", render: (r) => <Button size="sm" variant="outline" onClick={() => setOpen(r)}>View / Print Receipt</Button> },
        ]}
      />
      {money.map((m) => <LedgerTable key={m.child.student_id} name={m.child.name} lines={m.statement.ledger} />)}
      <PrintDialog open={!!open} title="Receipt" docCode="FIN" onClose={() => setOpen(null)}>
        {open && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm text-slate-900 tabular-nums">
            <dt>Campus</dt><dd>{open.child.institution_name}</dd>
            <dt>Receipt number</dt><dd>{open.number}</dd>
            <dt>Date</dt><dd>{day(open.date)}</dd>
            <dt>Student</dt><dd>{open.child.name} · Roll No {open.child.roll_no || "not assigned"}</dd>
            <dt>Paid for</dt><dd>{open.head}</dd>
            <dt>Amount</dt><dd className="font-bold">{inr.format(open.amount)}</dd>
            <dt>Mode</dt><dd>{open.mode.replace(/_/g, " ")}</dd>
            <dt>Status</dt><dd>{open.status.replace(/_/g, " ")}</dd>
          </dl>
        )}
      </PrintDialog>
    </div>
  );
}
