/** One spreadsheet row of the marks grid: attendance toggle, bounded marks input, live % / grade, remark. */
import { memo } from "react";
import { percentOf, gradeFor, REMARK_MAX, validateMarks, type RowDraft } from "./marks-helpers";
import type { SheetRow } from "./exams-types";

interface Props {
  row: SheetRow;
  draft: RowDraft;
  max: number;
  passPct: number;
  disabled: boolean;
  onChange: (memberId: number, patch: Partial<RowDraft>) => void;
}

const seg = (active: boolean, tone: string) =>
  `px-2.5 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${active ? tone : "bg-white text-ink-700 hover:bg-limestone-100"}`;

function MarkRowImpl({ row, draft, max, passPct, disabled, onChange }: Props) {
  const check = validateMarks(draft.marks, max);
  const invalid = !draft.absent && !check.valid && !check.blank;
  const pct = check.value === null ? null : percentOf(check.value, max);
  const id = `marks-${row.member_id}`;
  return (
    <tr className="border-b border-ink-900/5 align-top">
      <td className="px-3 py-2 tabular-nums text-ink-700">{row.roll_number ?? "—"}</td>
      <td className="px-3 py-2 font-medium text-ink-900">{row.name}</td>
      <td className="px-3 py-2">
        <div role="group" aria-label={`Attendance for ${row.name}`} className="inline-flex overflow-hidden rounded-lg border border-ink-900/15">
          <button type="button" aria-pressed={!draft.absent} disabled={disabled} className={seg(!draft.absent, "bg-emerald-600 text-white")}
            onClick={() => onChange(row.member_id, { absent: false })}>Present</button>
          <button type="button" aria-pressed={draft.absent} disabled={disabled} className={seg(draft.absent, "bg-rose-600 text-white")}
            onClick={() => onChange(row.member_id, { absent: true, marks: "" })}>Absent</button>
        </div>
      </td>
      <td className="px-3 py-2">
        <input id={id} type="number" inputMode="decimal" min={0} max={max} step="0.5" value={draft.marks} disabled={disabled || draft.absent}
          aria-label={`Marks for ${row.name}`} aria-invalid={invalid} aria-describedby={invalid ? `${id}-err` : undefined}
          onChange={(e) => onChange(row.member_id, { marks: e.target.value })}
          className={`h-9 w-24 rounded-lg border bg-white px-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-copper-500 disabled:opacity-50 ${invalid ? "border-rose-500" : "border-ink-900/15"}`} />
        {invalid ? <p id={`${id}-err`} role="alert" className="mt-1 text-xs text-rose-600">{check.error}</p> : null}
      </td>
      <td className="px-3 py-2 tabular-nums text-ink-700">{draft.absent ? "—" : pct === null ? "—" : `${pct.toFixed(1)}%`}</td>
      <td className="px-3 py-2 font-semibold tabular-nums text-ink-900">{draft.absent ? "AB" : pct === null ? "—" : gradeFor(pct, passPct)}</td>
      <td className="px-3 py-2">
        <input type="text" value={draft.remarks} maxLength={REMARK_MAX} disabled={disabled} aria-label={`Remark for ${row.name}`}
          onChange={(e) => onChange(row.member_id, { remarks: e.target.value })}
          className="h-9 w-full min-w-40 rounded-lg border border-ink-900/15 bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-copper-500 disabled:opacity-50" />
      </td>
    </tr>
  );
}

export const MarkRow = memo(MarkRowImpl);
