import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { ExamPaper } from "@/types/campus-academics";
import { notify } from "../shared/kit";
import { AssignModal } from "./AssignModal";
import { CycleSelect, useCycles } from "./useCycles";

export function RosterTab({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const { cycles, current, setPicked } = useCycles(institutionId);
  const [pick, setPick] = React.useState<number | null>(null);
  const schedule = useQuery({ queryKey: ["desk-schedule", institutionId, current?.id], queryFn: () => campusAcademics.schedule(institutionId, current!.id), enabled: !!current });
  const rows = schedule.data ?? [];
  const remove = useMutation({
    mutationFn: (id: number) => campusAcademics.unassign(institutionId, id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["desk-schedule", institutionId] }),
    onError: notify.fail,
  });
  const columns: DataTableColumn<ExamPaper>[] = [
    { key: "date", header: "Date", render: (p) => <span className="tabular-nums">{p.date} {p.start_time}–{p.end_time}</span> },
    { key: "hall", header: "Hall" }, { key: "course", header: "Course" }, { key: "batch", header: "Batch" },
    { key: "invigilators", header: "Invigilators", searchValue: (p) => p.invigilators.map((i) => i.name).join(" "), render: (p) => p.invigilators.length === 0 ? <span className="text-amber-700">Not assigned</span> : (
      <span className="flex flex-wrap gap-1">{p.invigilators.map((i) => (
        <span key={i.id} className="inline-flex items-center gap-1 rounded-full bg-limestone-200 px-2 py-0.5 text-xs">{i.name}
          <PermissionGate permission="exams.schedule.manage"><button type="button" aria-label={`Remove ${i.name}`} className="text-ink-500 hover:text-red-700" onClick={(e) => { e.stopPropagation(); remove.mutate(i.id); }}>×</button></PermissionGate></span>
      ))}</span>
    ) },
    { key: "actions", header: "", searchValue: () => "", render: (p) => <PermissionGate permission="exams.schedule.manage"><Button size="sm" variant="outline" onClick={() => setPick(p.id)}>Assign</Button></PermissionGate> },
  ];
  if (schedule.isError) return <CampusOsError message="The duty roster could not be loaded." retry={() => void schedule.refetch()} />;
  return (
    <div className="space-y-4">
      <CycleSelect cycles={cycles} current={current} onPick={setPicked} />
      <DataTable<ExamPaper> columns={columns} rows={rows} loading={schedule.isLoading} rowKey={(p) => p.id} searchKeys={["course", "batch", "hall"]} searchPlaceholder="Search the roster…" emptyTitle="No exams scheduled" emptyDescription="Schedule exams first, then assign invigilators here." />
      <AssignModal institutionId={institutionId} paper={rows.find((p) => p.id === pick) ?? null} onClose={() => setPick(null)} />
    </div>
  );
}
