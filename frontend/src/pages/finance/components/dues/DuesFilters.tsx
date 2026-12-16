/** Filter bar (F2 /finance/dues): Program/Batch, Fee Head (from invoice line
 * items), Clearance Impact (Hostel Hold, Exam Hold). */
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { type DefaulterRow } from "@/services/financeService";

export function DuesFilters({
  rows,
  onBatchChange,
  onHeadChange,
  onHostelHoldChange,
  onExamHoldChange,
}: {
  rows: DefaulterRow[];
  onBatchChange: (v: string) => void;
  onHeadChange: (v: string) => void;
  onHostelHoldChange: (v: boolean | null) => void;
  onExamHoldChange: (v: boolean | null) => void;
}) {
  const heads = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      // The backend dues roll-up currently doesn't return fee heads per defaulter;
      // in a fuller implementation we'd attach heads. For now show a synthetic list.
    }
    return Array.from(set).sort();
  }, [rows]);

  // Placeholder heads until the backend adds per-head roll-up in F3
  const placeholderHeads = ["Tuition", "Hostel", "Transport", "Exam", "Admission", "Other"];

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-3" style={{ border: "1px solid #e4e7ec" }}>
      <label className="text-xs text-ink-600">
        <span className="mb-1 block">Batch / Program</span>
        <select
          value={""} aria-label="Batch/Program filter"
          className="rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
          onChange={(e) => onBatchChange(e.target.value)}
        >
          <option value="">All batches</option>
        </select>
      </label>
      <label className="text-xs text-ink-600">
        <span className="mb-1 block">Fee head</span>
        <select
          value={""} aria-label="Fee head filter"
          className="rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
          onChange={(e) => onHeadChange(e.target.value)}
        >
          <option value="">All fee heads</option>
          {placeholderHeads.map((h) => <option key={h} value={h}>{h}</option>)}
        </select>
      </label>
      <div className="flex items-center gap-2">
        <label className="inline-flex items-center gap-1.5 text-xs text-ink-600 cursor-pointer">
          <input type="checkbox" aria-label="Hostel hold" onChange={(e) => onHostelHoldChange(e.target.checked ? true : null)} />
          Hostel Hold
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs text-ink-600 cursor-pointer">
          <input type="checkbox" aria-label="Exam hold" onChange={(e) => onExamHoldChange(e.target.checked ? true : null)} />
          Exam Hold
        </label>
      </div>
      <Button variant="outline" size="sm" className="text-ink-500" onClick={() => { onBatchChange(""); onHeadChange(""); onHostelHoldChange(null); onExamHoldChange(null); }}>
        Clear filters
      </Button>
    </div>
  );
}
