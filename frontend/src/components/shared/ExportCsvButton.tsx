/**
 * ExportCsvButton — client-side CSV download for workspace lists (Answers doc:
 * Camp-Admin gets people CSV exports, Camp-Teacher exports attendance/grade
 * CSVs, impersonation audit exports). Exports the rows the page passes in —
 * call sites hand it the already-filtered rows so exports match the view.
 */
import { Download } from "lucide-react";

/** Escape a CSV cell: quotes, commas, newlines; guard formula injection (=, +, -, @). */
function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  if (/[",\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Build a CSV string from column headers + aligned rows. */
export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n");
}

/** Trigger a client-side download of `csv` as `filename.csv`. */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function ExportCsvButton({
  filename,
  headers,
  rows,
  label = "Export CSV",
  disabled,
  className,
}: {
  filename: string;
  headers: string[];
  /** Aligned with `headers`; values are stringified. */
  rows: unknown[][];
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  const exportNow = () => {
    downloadCsv(filename, toCsv(headers, rows));
  };
  return (
    <button
      type="button"
      onClick={exportNow}
      disabled={disabled || rows.length === 0}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-700 transition-colors hover:bg-ink-900/5 disabled:cursor-not-allowed disabled:opacity-50 ${className ?? ""}`}
      style={{ border: "1px solid #e4e7ec" }}
      aria-label={`${label} (${rows.length} rows)`}
    >
      <Download size={13} />
      {label}
    </button>
  );
}
