/** Daily Counter Reconciliation (F2 Tab 3): today's collections grouped by
 * payment mode for the logged-in cashier, Close Day Counter form with live
 * variance (₹0 green / discrepancy rose), past closing logs. */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { financeService } from "@/services/financeService";
import { PAYMENT_MODE_LABEL, formatInr, todayIso } from "../finance-helpers";
import { usePermission } from "@/auth/rbac/usePermission";
import { useAuthStore } from "@/store/auth";

export function CounterPanel({ iid }: { iid: number }) {
  const qc = useQueryClient();
  const { role } = usePermission();
  const me = useAuthStore((s) => s.user);
  const [counted, setCounted] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const today = todayIso();

  const receipts = useQuery({
    queryKey: ["finance-receipts", iid, "today"],
    queryFn: () => financeService.receipts(iid, { date_from: today, date_to: today, status: "POSTED" }),
  });
  const batches = useQuery({
    queryKey: ["finance-counter-batches", iid],
    queryFn: () => financeService.counterBatches(iid),
  });

  // Mirror of the backend guard: counter totals belong to the logged-in cashier.
  const myToday = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const r of receipts.data ?? []) {
      if (me && r.collected_by === me.id) {
        totals[r.payment_mode] = (totals[r.payment_mode] ?? 0) + r.total_amount;
      }
    }
    return totals;
  }, [receipts.data, me]);
  const systemCash = myToday.CASH ?? 0;
  const variance = counted === "" ? null : Number(counted) - systemCash;

  const close = async () => {
    if (counted === "") {
      toast.error("Enter the physical cash counted");
      return;
    }
    setPending(true);
    try {
      const res = await financeService.counterClose(iid, {
        closing_date: today,
        physical_cash_counted: Number(counted),
        notes: notes || undefined,
      });
      toast.success(`Day closed — variance ${formatInr(res.variance)}`);
      setCounted("");
      setNotes("");
      void qc.invalidateQueries({ queryKey: ["finance-counter-batches", iid] });
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not close the day");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
          <h3 className="text-sm font-semibold text-ink-strong">Today's collections by mode</h3>
          <p className="mt-1 text-xs text-ink-500">
            Posted receipts for {role === "finance" ? "you" : "the desk"} · {today}
          </p>
          <div className="mt-3 space-y-2">
            {Object.entries(PAYMENT_MODE_LABEL).map(([mode, label]) => {
              const amount = myToday[mode] ?? 0;
              return (
                <div key={mode} className="flex items-center justify-between text-sm">
                  <span className="text-ink-600">{label}</span>
                  <span className={`tabular-nums font-medium ${amount > 0 ? "text-ink-900" : "text-ink-300"}`}>
                    {formatInr(amount)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
          <h3 className="text-sm font-semibold text-ink-strong">Close day counter</h3>
          <label className="mt-3 block text-xs text-ink-600">
            <span className="mb-1 block">Physical cash counted (₹)</span>
            <Input
              type="number" min={0} value={counted}
              aria-label="Physical cash counted"
              onChange={(e) => setCounted(e.target.value)}
              placeholder={String(systemCash)}
            />
          </label>
          <label className="mt-3 block text-xs text-ink-600">
            <span className="mb-1 block">Notes (optional)</span>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Drawer short / excess context…" />
          </label>
          <p className="mt-3 text-sm text-ink-700">
            System cash: <strong className="tabular-nums">{formatInr(systemCash)}</strong> · Variance:{" "}
            {variance === null ? (
              <span className="text-ink-400">—</span>
            ) : variance === 0 ? (
              <strong className="tabular-nums text-emerald-600">₹0</strong>
            ) : (
              <strong className="tabular-nums text-rose-600">{formatInr(variance)}</strong>
            )}
          </p>
          <div className="mt-4 flex justify-end">
            <Button size="sm" disabled={pending} onClick={() => void close()}>
              {pending ? "Closing…" : "Close Day Counter"}
            </Button>
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
        <h3 className="text-sm font-semibold text-ink-strong">Past closing logs</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-ink-400">
                <th className="py-2">Closing date</th>
                <th className="py-2 text-right">System cash</th>
                <th className="py-2 text-right">Counted</th>
                <th className="py-2 text-right">Variance</th>
                <th className="py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {(batches.data ?? []).length === 0 ? (
                <tr><td colSpan={5} className="py-4 text-center text-ink-500">No closing batches yet.</td></tr>
              ) : null}
              {(batches.data ?? []).map((b) => (
                <tr key={b.id} className="border-t" style={{ borderTopColor: "#f1f3f5" }}>
                  <td className="py-2 text-ink-800">{b.closing_date}</td>
                  <td className="py-2 text-right tabular-nums">{formatInr(b.system_totals.CASH ?? 0)}</td>
                  <td className="py-2 text-right tabular-nums">{formatInr(b.physical_cash_counted)}</td>
                  <td className={`py-2 text-right tabular-nums font-medium ${b.variance === 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {formatInr(b.variance)}
                  </td>
                  <td className="py-2 text-ink-600">{b.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
