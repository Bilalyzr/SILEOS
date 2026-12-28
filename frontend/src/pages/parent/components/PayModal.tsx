/** Choose how much of one installment to pay. It closes before the gateway window opens. */
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import type { FeeRow } from "./fee-rows";
import { inr } from "./parts";

function Form({ row, onPay }: { row: FeeRow; onPay: (amount: number) => void }) {
  const [amount, setAmount] = useState(String(row.balance));
  const value = Number(amount);
  const submit = (e: FormEvent) => { e.preventDefault(); if (value > 0 && value <= row.balance) onPay(value); };
  return (
    <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
      <p>{row.child.name} · {row.item}</p>
      <p className="tabular-nums">Balance due {inr.format(row.balance)}. You can pay all of it or a part.</p>
      <label className="block">Amount (₹)
        <input type="number" required min={1} max={row.balance} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums" />
      </label>
      <div className="flex justify-end"><Button type="submit">Proceed to pay</Button></div>
    </form>
  );
}

export function PayModal({ row, onClose, onPay }: { row: FeeRow | null; onClose: () => void; onPay: (row: FeeRow, amount: number) => void }) {
  return (
    <GlassDialog open={!!row} onOpenChange={(o) => { if (!o) onClose(); }} title="Pay now">
      {row && <Form key={row.key} row={row} onPay={(amount) => { onClose(); onPay(row, amount); }} />}
    </GlassDialog>
  );
}
