/** Tab 2 — upcoming exams for my batches plus the faculty invigilation duty roster. */
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { fetchInvigilation, fetchUpcoming, keys } from "./exams-api";
import type { ExamPaper, InvigilationDuty } from "./exams-types";
import { formatWhen } from "./SheetEditor";

const when = (iso: string, minutes: number) => (
  <span className="tabular-nums">{formatWhen(iso)}<span className="block text-xs text-ink-500">{minutes} min</span></span>
);

const EXAM_COLUMNS: DataTableColumn<ExamPaper>[] = [
  { key: "starts_at", header: "Date & Time", render: (p) => when(p.starts_at, p.duration_minutes) },
  { key: "exam_name", header: "Exam", render: (p) => <span className="font-medium text-ink-900">{p.exam_name}</span> },
  { key: "subject", header: "Subject" },
  { key: "batch_name", header: "Batch" },
  { key: "room", header: "Room", render: (p) => p.room || "—" },
  { key: "exam_status", header: "Status", render: (p) => <StatusBadge status={p.exam_status} label={p.exam_status[0].toUpperCase() + p.exam_status.slice(1)} /> },
];

const DUTY_COLUMNS: DataTableColumn<InvigilationDuty>[] = [
  { key: "starts_at", header: "Date & Time", render: (d) => when(d.starts_at, d.duration_minutes) },
  { key: "exam_name", header: "Exam / Subject", render: (d) => (<span className="font-medium text-ink-900">{d.exam_name}<span className="block text-xs font-normal text-ink-500">{d.subject}</span></span>) },
  { key: "hall", header: "Hall No", render: (d) => d.hall || "—" },
  { key: "reporting_at", header: "Reporting Time", render: (d) => <span className="tabular-nums">{d.reporting_at ? formatWhen(d.reporting_at) : "—"}</span> },
];

export function ScheduleTab({ iid }: { iid: number }) {
  const upcoming = useQuery({ queryKey: keys.upcoming(iid), queryFn: () => fetchUpcoming(iid) });
  const duty = useQuery({ queryKey: keys.invigilation(iid), queryFn: () => fetchInvigilation(iid) });
  if (upcoming.isLoading || duty.isLoading) return <CampusOsLoading label="Loading exam schedule" />;
  return (
    <div className="space-y-6">
      <section className="space-y-2" aria-label="Upcoming exams">
        <h3 className="text-sm font-semibold text-ink-900">Upcoming exams for my batches</h3>
        {upcoming.isError ? <CampusOsError message={errorMessage(upcoming.error, "Upcoming exams could not be loaded.")} retry={() => void upcoming.refetch()} /> : (
          <DataTable<ExamPaper> rows={upcoming.data ?? []} rowKey={(p) => p.paper_id} columns={EXAM_COLUMNS} searchKeys={["exam_name", "subject", "batch_name"]}
            searchPlaceholder="Search exams…" emptyTitle="No upcoming exams" emptyDescription="Scheduled papers for your batches show up here." />
        )}
      </section>
      <section className="space-y-2" aria-label="Invigilation duty roster">
        <h3 className="text-sm font-semibold text-ink-900">Invigilation duty roster</h3>
        {duty.isError ? <CampusOsError message={errorMessage(duty.error, "Your invigilation duties could not be loaded.")} retry={() => void duty.refetch()} /> : (
          <DataTable<InvigilationDuty> rows={duty.data ?? []} rowKey={(d) => d.id} columns={DUTY_COLUMNS} searchKeys={["exam_name", "subject", "hall"]}
            emptyTitle="No invigilation duty assigned" emptyDescription="Duties assigned by the exam cell appear here." />
        )}
      </section>
    </div>
  );
}
