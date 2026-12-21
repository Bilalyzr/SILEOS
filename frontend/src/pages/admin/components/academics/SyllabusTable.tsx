import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { SyllabusRow } from "@/types/campus-academics";
import { Meter } from "../shared/kit";

/** Live syllabus completion across every course the faculty teach. */
export function SyllabusTable({ institutionId }: { institutionId: number }) {
  const query = useQuery({ queryKey: ["desk-syllabus", institutionId], queryFn: () => campusAcademics.syllabus(institutionId) });
  const columns: DataTableColumn<SyllabusRow>[] = [
    { key: "code", header: "Code", render: (r) => <span className="font-mono">{r.code || "—"}</span> },
    { key: "title", header: "Course" },
    { key: "faculty", header: "Faculty", searchValue: (r) => r.faculty.join(" "), render: (r) => r.faculty.join(", ") || "Not assigned" },
    { key: "units", header: "Units done", searchValue: () => "", render: (r) => <span className="tabular-nums">{r.units_completed} / {r.units_planned}</span> },
    { key: "pct", header: "Completion", searchValue: () => "", render: (r) => (
      <div className="w-40 space-y-1"><span className="text-sm tabular-nums" data-testid="syllabus-pct">{r.completion_pct}%</span><Meter value={r.completion_pct} max={100} tone={r.units_planned > 0 && r.completion_pct < 30 ? "warn" : "ok"} /></div>
    ) },
  ];
  if (query.isError) return <CampusOsError message="Syllabus progress could not be loaded." retry={() => void query.refetch()} />;
  return <DataTable<SyllabusRow> columns={columns} rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => r.course_id} searchKeys={["title", "code"]} searchPlaceholder="Search courses…" emptyTitle="No courses yet" emptyDescription="Add courses to the catalog to track their syllabus." />;
}
