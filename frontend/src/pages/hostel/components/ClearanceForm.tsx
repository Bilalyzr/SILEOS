import type { HostelClearance } from "@/api/campus-hostel";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatMoney } from "@/components/institutions/CampusOsPrimitives";

export interface ClearanceDraft {
  key_returned: boolean;
  room_inspected: boolean;
  damage_charges: string;
  damage_settled: boolean;
  note: string;
}

export const draftFrom = (c: HostelClearance): ClearanceDraft => ({
  key_returned: c.key_returned,
  room_inspected: c.room_inspected,
  damage_charges: c.damage_charges ? String(c.damage_charges) : "",
  damage_settled: c.damage_settled,
  note: c.note,
});

/** The 3-point checklist. Finance dues are read-only: the server computes them from the fee ledger. */
export function ClearanceForm({ draft, onChange, server }: { draft: ClearanceDraft; onChange: (next: ClearanceDraft) => void; server: HostelClearance }) {
  const set = <K extends keyof ClearanceDraft>(key: K, value: ClearanceDraft[K]) => onChange({ ...draft, [key]: value });
  const owed = server.dues_balance > 0;
  return (
    <div className="space-y-4">
      <section className="campus-panel p-3">
        <h3 className="text-sm font-semibold">1 · Keys returned</h3>
        <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.key_returned} onChange={(e) => set("key_returned", e.target.checked)} /> The room key has been handed back</label>
      </section>
      <section className="campus-panel space-y-2 p-3">
        <h3 className="text-sm font-semibold">2 · Room inspection and damage</h3>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.room_inspected} onChange={(e) => set("room_inspected", e.target.checked)} /> The room has been inspected</label>
        <div className="campus-form-grid">
          <label className="campus-form">Damage charges<input className="campus-select" type="number" min={0} step="0.01" value={draft.damage_charges} onChange={(e) => set("damage_charges", e.target.value)} placeholder="0.00" /></label>
          <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.damage_settled} onChange={(e) => set("damage_settled", e.target.checked)} /> Damage charges are settled</label>
        </div>
        <label className="campus-form">Inspection and damage notes<textarea className="campus-select" rows={2} maxLength={500} value={draft.note} onChange={(e) => set("note", e.target.value)} /></label>
      </section>
      <section className="campus-panel flex items-center justify-between gap-3 p-3">
        <div>
          <h3 className="text-sm font-semibold">3 · Finance dues</h3>
          <p className="text-xs text-ink-500">Read from Finance. This screen cannot change it.</p>
        </div>
        <div className="text-right">
          <StatusBadge status={owed ? "pending" : "paid"} label={owed ? `${formatMoney(server.dues_balance)} due` : "Cleared"} />
        </div>
      </section>
    </div>
  );
}
