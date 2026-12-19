/** Tab 3 — Re-evaluation queue with Open / Closed / All filter and a review drawer. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { fetchReevals, keys } from "./exams-api";
import type { Reevaluation } from "./exams-types";
import { isClosed, ReevalDrawer } from "./ReevalDrawer";

const FILTERS = [{ key: "open", label: "Open" }, { key: "closed", label: "Closed" }, { key: "all", label: "All" }] as const;
type Filter = (typeof FILTERS)[number]["key"];

export function ReevalTab({ iid }: { iid: number }) {
  const [filter, setFilter] = useState<Filter>("open");
  const [openId, setOpenId] = useState<number | null>(null);
  const q = useQuery({ queryKey: keys.reevals(iid), queryFn: () => fetchReevals(iid) });
  if (q.isLoading) return <CampusOsLoading label="Loading re-evaluation requests" />;
  if (q.isError) return <CampusOsError message={errorMessage(q.error, "Re-evaluation requests could not be loaded.")} retry={() => void q.refetch()} />;
  const all = q.data ?? [];
  const rows = all.filter((r) => filter === "all" || (filter === "closed") === isClosed(r));
  const current = all.find((r) => r.id === openId) ?? null;

  const columns: DataTableColumn<Reevaluation>[] = [
    { key: "student_name", header: "Student", render: (r) => <span className="font-medium text-ink-900">{r.student_name}</span> },
    { key: "exam_name", header: "Exam · Subject", render: (r) => `${r.exam_name} · ${r.subject}`, searchValue: (r) => `${r.exam_name} ${r.subject}` },
    { key: "original_marks", header: "Original", render: (r) => <span className="tabular-nums">{r.original_marks ?? "—"} / {r.max_marks}</span> },
    { key: "reason", header: "Student's reason", render: (r) => <span className="line-clamp-2 max-w-xs text-ink-700">{r.reason}</span> },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status.toLowerCase()} label={r.status[0] + r.status.slice(1).toLowerCase()} /> },
    { key: "id", header: "", className: "w-24 text-right", render: (r) => (
      <Button type="button" size="sm" variant="outline" aria-label={`${isClosed(r) ? "View" : "Review"} request from ${r.student_name}`} onClick={() => setOpenId(r.id)}>{isClosed(r) ? "View" : "Review"}</Button>
    ) },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Request status filter">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}
            className={`rounded-pill px-3 py-1 text-sm font-medium transition ${filter === f.key ? "bg-copper-500 text-white" : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"}`}>{f.label}</button>
        ))}
      </div>
      <DataTable<Reevaluation> rows={rows} rowKey={(r) => r.id} columns={columns} searchKeys={["student_name", "exam_name", "subject"]} searchPlaceholder="Search requests…"
        emptyTitle="No re-evaluation requests" emptyDescription="Requests assigned to you for review appear here." />
      {current ? <ReevalDrawer key={current.id} iid={iid} item={current} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}
