/** At-risk students table with a "Log Intervention" action per row. */
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmtPct } from "./progress-helpers";
import type { AtRiskStudent } from "./progress-types";

export function AtRiskTable({ rows, onLog }: { rows: readonly AtRiskStudent[]; onLog: (s: AtRiskStudent) => void }) {
  const columns: DataTableColumn<AtRiskStudent>[] = [
    { key: "name", header: "Name", render: (s) => <span className="font-medium text-ink-900">{s.name}</span> },
    { key: "roll_number", header: "Roll No", className: "w-24 tabular-nums" },
    { key: "batch_name", header: "Batch", className: "w-28" },
    { key: "attendance_pct", header: "Attendance", className: "w-28 tabular-nums", searchValue: () => "", render: (s) => fmtPct(s.attendance_pct) },
    { key: "average", header: "Average", className: "w-24 tabular-nums", searchValue: () => "", render: (s) => fmtPct(s.average) },
    { key: "risk_reasons", header: "Reasons", searchValue: (s) => s.risk_reasons.join(" "), render: (s) => <span className="text-xs text-ink-700">{s.risk_reasons.join("; ")}</span> },
    { key: "has_open_intervention", header: "Intervention", className: "w-32", searchValue: () => "", render: (s) => (s.has_open_intervention ? <Badge variant="warning" size="sm">Open intervention</Badge> : <span className="text-ink-400">—</span>) },
    {
      key: "member_id", header: "", className: "w-40 text-right", searchValue: () => "",
      render: (s) => <Button type="button" size="sm" variant="outline" aria-label={`Log intervention for ${s.name}`} onClick={() => onLog(s)}>Log Intervention</Button>,
    },
  ];
  return (
    <DataTable<AtRiskStudent> rows={rows} rowKey={(s) => s.member_id} columns={columns} searchKeys={["name", "roll_number", "batch_name"]}
      searchPlaceholder="Search at-risk students…" emptyTitle="No at-risk students" emptyDescription="Nobody is below 75% attendance or failing right now." />
  );
}
