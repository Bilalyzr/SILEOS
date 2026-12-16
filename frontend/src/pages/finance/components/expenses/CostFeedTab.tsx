/** Cross-Module Cost Feed & Petty Cash (Tab 3): read-only synced summary of
 * Transport Fuel & Garage Maintenance + Hostel Maintenance/Mess, plus
 * compact Petty Cash book (Opening Float, Cash Outflows, Replenishments, Current Balance). */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { financeService, type CrossModuleCostFeed, type PettyCashRow } from "@/services/financeService";
import { formatInr } from "../finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";

export function CostFeedTab({
  iid,
  costFeed,
  loading,
  pettyCash,
  loadingPetty,
  onChanged,
}: {
  iid: number;
  costFeed: CrossModuleCostFeed | undefined;
  loading: boolean;
  pettyCash: PettyCashRow[];
  loadingPetty: boolean;
  onChanged: () => void;
}) {
  const [drawer, setDrawer] = useState<PettyCashRow | null>(null);
  const [newEntry, setNewEntry] = useState({
    cashier_id: 0,
    date: new Date().toISOString().slice(0, 10),
    opening_float: 0,
    cash_outflows: 0,
    replenishments: 0,
    current_balance: 0,
    notes: "",
  });
  const [pending, setPending] = useState(false);

  const openDrawer = (p: PettyCashRow) => setDrawer(p);
  const closeDrawer = () => setDrawer(null);

  const submitPetty = async () => {
    if (!newEntry.date || !newEntry.cashier_id) {
      toast.error("Cashier and date are required");
      return;
    }
    setPending(true);
    try {
      await financeService.pettyCashUpsert(iid, newEntry);
      toast.success("Petty cash entry saved");
      setNewEntry({ cashier_id: 0, date: new Date().toISOString().slice(0, 10), opening_float: 0, cash_outflows: 0, replenishments: 0, current_balance: 0, notes: "" });
      onChanged();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Save failed");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Cross-Module Cost Feed */}
      <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
        <h3 className="text-sm font-semibold text-ink-strong">Cross-Module Cost Feed</h3>
        <p className="mt-1 text-xs text-ink-500">
          Read-only synced summary: Transport (Fuel + Garage Maintenance) + Hostel (Mess + Maintenance).
        </p>
        {loading ? (
          <div className="mt-3 text-center text-ink-500">Loading cost feed…</div>
        ) : costFeed ? (
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            <CostCard title="Transport — Fuel" value={costFeed.transport.fuel} />
            <CostCard title="Transport — Maintenance" value={costFeed.transport.maintenance} />
            <CostCard title="Transport — Total" value={costFeed.transport.total} strong />
            <CostCard title="Hostel — Mess & Maintenance" value={costFeed.hostel.total} />
            <CostCard title="Grand Total" value={costFeed.grand_total} strong tone="rejected" />
          </div>
        ) : (
          <div className="mt-3 text-center text-ink-500">No cost data available</div>
        )}
      </div>

      {/* Petty Cash Book */}
      <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
        <div className="flex justify-between items-center">
          <h3 className="text-sm font-semibold text-ink-strong">Petty Cash Book</h3>
          <Button size="sm" onClick={() => { setNewEntry({ cashier_id: 0, date: new Date().toISOString().slice(0, 10), opening_float: 0, cash_outflows: 0, replenishments: 0, current_balance: 0, notes: "" }); setDrawer({ id: 0, cashier_id: 0, date: new Date().toISOString().slice(0, 10), opening_float: 0, cash_outflows: 0, replenishments: 0, current_balance: 0, notes: "" } as any); }}>
            + Record Entry
          </Button>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-ink-400">
                <th className="py-2">Date</th>
                <th className="py-2">Cashier</th>
                <th className="py-2 text-right">Opening Float</th>
                <th className="py-2 text-right">Cash Outflows</th>
                <th className="py-2 text-right">Replenishments</th>
                <th className="py-2 text-right">Current Balance</th>
                <th className="py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {loadingPetty ? (
                <tr><td colSpan={7} className="py-4 text-center text-ink-500">Loading…</td></tr>
              ) : pettyCash.length === 0 ? (
                <tr><td colSpan={7} className="py-4 text-center text-ink-500">No petty cash entries yet</td></tr>
              ) : (
                pettyCash.map((p) => (
                  <tr key={p.id} className="border-t" style={{ borderTopColor: "#f1f3f5" }}>
                    <td className="py-2 text-ink-800">{p.date}</td>
                    <td className="py-2 text-ink-600">#{p.cashier_id}</td>
                    <td className="py-2 text-right tabular-nums">{formatInr(p.opening_float)}</td>
                    <td className="py-2 text-right tabular-nums text-rose-600">{formatInr(p.cash_outflows)}</td>
                    <td className="py-2 text-right tabular-nums text-emerald-600">{formatInr(p.replenishments)}</td>
                    <td className="py-2 text-right tabular-nums font-medium text-ink-900">{formatInr(p.current_balance)}</td>
                    <td className="py-2 text-ink-600">{p.notes || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {drawer ? (
          <>
            <DetailDrawer
              open={true}
              title={drawer.id ? `Petty Cash — {drawer.date}` : "Record Petty Cash Entry"}
              onClose={closeDrawer}
              footer={
                drawer.id ? (
                  <Button variant="outline" size="sm" onClick={closeDrawer}>Close</Button>
                ) : (
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={closeDrawer}>Cancel</Button>
                    <Button size="sm" disabled={pending || !newEntry.cashier_id || !newEntry.date} onClick={() => void submitPetty()}>
                      {pending ? "Saving…" : "Save Entry"}
                    </Button>
                  </div>
                )
              }
            >
              {drawer.id === 0 ? (
                <div className="space-y-3">
                  <label className="block text-xs text-ink-600">
                    <span className="mb-1 block">Cashier ID</span>
                    <Input type="number" min={1} value={newEntry.cashier_id} onChange={(e) => setNewEntry({ ...newEntry, cashier_id: Number(e.target.value) || 0 })} placeholder="User ID of cashier" />
                  </label>
                  <label className="block text-xs text-ink-600">
                    <span className="mb-1 block">Date</span>
                    <Input type="date" value={newEntry.date} onChange={(e) => setNewEntry({ ...newEntry, date: e.target.value })} />
                  </label>
                  <label className="block text-xs text-ink-600">
                    <span className="mb-1 block">Opening Float (₹)</span>
                    <Input type="number" min={0} step={0.01} value={newEntry.opening_float} onChange={(e) => setNewEntry({ ...newEntry, opening_float: Number(e.target.value) || 0 })} />
                  </label>
                  <label className="block text-xs text-ink-600">
                    <span className="mb-1 block">Cash Outflows (₹)</span>
                    <Input type="number" min={0} step={0.01} value={newEntry.cash_outflows} onChange={(e) => setNewEntry({ ...newEntry, cash_outflows: Number(e.target.value) || 0 })} />
                  </label>
                  <label className="block text-xs text-ink-600">
                    <span className="mb-1 block">Replenishments (₹)</span>
                    <Input type="number" min={0} step={0.01} value={newEntry.replenishments} onChange={(e) => setNewEntry({ ...newEntry, replenishments: Number(e.target.value) || 0 })} />
                  </label>
                  <label className="block text-xs text-ink-600">
                    <span className="mb-1 block">Current Balance (₹)</span>
                    <Input type="number" step={0.01} value={newEntry.current_balance} onChange={(e) => setNewEntry({ ...newEntry, current_balance: Number(e.target.value) || 0 })} />
                  </label>
                  <label className="block text-xs text-ink-600">
                    <span className="mb-1 block">Notes</span>
                    <Input value={newEntry.notes} onChange={(e) => setNewEntry({ ...newEntry, notes: e.target.value })} placeholder="Day 1 / Replenished from main safe…" />
                  </label>
                </div>
              ) : (
                <div className="space-y-2 text-sm">
                  <p><span className="font-medium text-ink-700">Cashier:</span> #{drawer.cashier_id}</p>
                  <p><span className="font-medium text-ink-700">Date:</span> {drawer.date}</p>
                  <p><span className="font-medium text-ink-700">Opening Float:</span> {formatInr(drawer.opening_float)}</p>
                  <p><span className="font-medium text-ink-700">Cash Outflows:</span> {formatInr(drawer.cash_outflows)}</p>
                  <p><span className="font-medium text-ink-700">Replenishments:</span> {formatInr(drawer.replenishments)}</p>
                  <p><span className="font-medium text-ink-700">Current Balance:</span> {formatInr(drawer.current_balance)}</p>
                  <p><span className="font-medium text-ink-700">Notes:</span> {drawer.notes || "—"}</p>
                </div>
              )}
            </DetailDrawer>
          </>
        ) : null}
      </div>
    </div>
  );
}

function CostCard({ title, value, strong, tone }: { title: string; value: number; strong?: boolean; tone?: "rejected" }) {
  return (
    <div className="rounded-xl bg-white p-3 text-center" style={{ border: "1px solid #e4e7ec" }}>
      <p className="text-xs uppercase tracking-wider text-ink-500">{title}</p>
      <p className={`mt-1 tabular-nums font-semibold ${strong ? "text-xl" : "text-lg"} ${tone === "rejected" ? "text-rose-700" : "text-ink-900"}`}>
        {formatInr(value)}
      </p>
    </div>
  );
}

import { useState } from "react";
import { formatInr } from "../finance-helpers";