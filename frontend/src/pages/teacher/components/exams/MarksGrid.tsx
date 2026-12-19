/** Spreadsheet-style marks table with a sticky header. */
import { CampusOsEmpty } from "@/components/institutions/CampusOsPrimitives";
import type { SheetRow } from "./exams-types";
import { MarkRow } from "./MarkRow";
import type { RowDraft } from "./marks-helpers";

const HEADS = ["Roll No", "Student Name", "Attendance", "Marks", "%", "Grade", "Remark"];

interface Props {
  rows: readonly SheetRow[];
  drafts: Record<number, RowDraft>;
  max: number;
  passMarks: number;
  disabled: boolean;
  onChange: (memberId: number, patch: Partial<RowDraft>) => void;
}

export function MarksGrid({ rows, drafts, max, passMarks, disabled, onChange }: Props) {
  if (!rows.length) return <CampusOsEmpty title="No students" description="This batch has no active students on the sheet yet." />;
  const passPct = max > 0 ? (passMarks / max) * 100 : 0;
  return (
    <div className="max-h-[32rem] overflow-auto rounded-xl border border-ink-900/10 bg-white">
      <table className="w-full min-w-[56rem] border-collapse text-left text-sm" aria-label="Marks entry sheet">
        <thead className="sticky top-0 z-10 bg-limestone-100 text-xs uppercase tracking-wide text-ink-600">
          <tr>{HEADS.map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <MarkRow key={r.member_id} row={r} draft={drafts[r.member_id]} max={max} passPct={passPct} disabled={disabled} onChange={onChange} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
