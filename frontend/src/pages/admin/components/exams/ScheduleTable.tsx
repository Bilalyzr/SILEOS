import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { ExamPaper } from "@/types/campus-academics";
import { notify } from "../shared/kit";

export function ScheduleTable({ institutionId, cycleId, locked }: { institutionId: number; cycleId: number; locked: boolean }) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["desk-schedule", institutionId, cycleId], queryFn: () => campusAcademics.schedule(institutionId, cycleId) });
  const remove = useMutation({
    mutationFn: (id: number) => campusAcademics.deletePaper(institutionId, id),
    onSuccess: () => { notify.ok("Removed from the schedule"); void qc.invalidateQueries({ queryKey: ["desk-schedule", institutionId, cycleId] }); },
    onError: notify.fail,
  });
  const columns: DataTableColumn<ExamPaper>[] = [
    { key: "date", header: "Date", render: (p) => <span className="tabular-nums">{p.date}</span> },
    { key: "session", header: "Session", searchValue: () => "", render: (p) => <span className="tabular-nums">{p.start_time}–{p.end_time}</span> },
    { key: "course", header: "Course" }, { key: "batch", header: "Batch" }, { key: "hall", header: "Hall" },
    { key: "seats", header: "Seats", searchValue: () => "", render: (p) => <span className="tabular-nums">{p.students} / {p.seating_capacity || "—"}</span> },
    { key: "actions", header: "", searchValue: () => "", render: (p) => locked ? null : <PermissionGate permission="exams.schedule.manage"><Button size="sm" variant="outline" disabled={remove.isPending} onClick={() => remove.mutate(p.id)}>Remove</Button></PermissionGate> },
  ];
  if (query.isError) return <CampusOsError message="The schedule could not be loaded." retry={() => void query.refetch()} />;
  return <DataTable<ExamPaper> columns={columns} rows={query.data ?? []} loading={query.isLoading} rowKey={(p) => p.id} searchKeys={["course", "batch", "hall"]} searchPlaceholder="Search the schedule…" exportCsv={{ filename: "exam-schedule" }} emptyTitle="Nothing scheduled" emptyDescription="Add the first exam to this cycle." />;
}
