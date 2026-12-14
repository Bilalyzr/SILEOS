import type { HostelBlock, RollSession } from "@/api/campus-hostel";
import { SESSION_LABEL, todayLocal } from "../rollcall-helpers";

export interface RollFilter {
  day: string;
  blockId: number | null;
  floor: string;
  session: RollSession;
}

/** Top bar: date, block, floor and session. The roll is taken per block, so a block is always chosen. */
export function RollControls({ blocks, floorOptions, value, onChange }: { blocks: readonly HostelBlock[]; floorOptions: readonly string[]; value: RollFilter; onChange: (next: RollFilter) => void }) {
  const set = <K extends keyof RollFilter>(key: K, next: RollFilter[K]) => onChange({ ...value, [key]: next });
  return (
    <div className="campus-form-grid" role="group" aria-label="Roll call controls">
      <label className="campus-form">
        Date
        <input className="campus-select" type="date" max={todayLocal()} value={value.day} onChange={(e) => e.target.value && set("day", e.target.value)} />
      </label>
      <label className="campus-form">
        Block
        <select className="campus-select" value={value.blockId ?? ""} onChange={(e) => onChange({ ...value, blockId: Number(e.target.value) || null, floor: "" })}>
          {blocks.length === 0 && <option value="">No blocks</option>}
          {blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      <label className="campus-form">
        Floor
        <select className="campus-select" value={value.floor} onChange={(e) => set("floor", e.target.value)}>
          <option value="">All floors</option>
          {floorOptions.map((f) => <option key={f || "none"} value={f}>{f ? `Floor ${f}` : "No floor set"}</option>)}
        </select>
      </label>
      <label className="campus-form">
        Session
        <select className="campus-select" value={value.session} onChange={(e) => set("session", e.target.value as RollSession)}>
          {(Object.keys(SESSION_LABEL) as RollSession[]).map((s) => <option key={s} value={s}>{SESSION_LABEL[s]}</option>)}
        </select>
      </label>
    </div>
  );
}
