/** Exam timetable: one row per paper of every published exam for the student's batch. */
import { DataTable } from "@/components/shared/DataTable";
import { QueryBoundary } from "../academics/student-ui";
import { useExamList } from "./exam-data";
import { fmtDate, fmtTime, text } from "./exam-helpers";
import type { ExamPaper } from "./exam-types";

interface Row extends ExamPaper { exam_name: string }

export function ScheduleTab({ iid }: { iid: number }) {
  const q = useExamList(iid);
  const rows: Row[] = (q.data ?? [])
    .flatMap((e) => e.papers.map((p) => ({ ...p, exam_name: e.name })))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return (
    <QueryBoundary query={q} label="your exam schedule">
      <DataTable<Row>
        rows={rows}
        rowKey={(r) => r.id}
        emptyTitle="No exams scheduled"
        emptyDescription="Your exam timetable will appear here once it is published for your batch."
        columns={[
          { key: "exam_name", header: "Exam", render: (r) => <span className="font-medium text-ink-900">{text(r.exam_name)}</span> },
          { key: "subject", header: "Subject", render: (r) => text(r.subject) },
          { key: "starts_at", header: "Date", className: "tabular-nums", render: (r) => fmtDate(r.starts_at) },
          { key: "time", header: "Time", className: "tabular-nums", render: (r) => `${fmtTime(r.starts_at)} - ${fmtTime(r.ends_at)}` },
          { key: "room", header: "Room", render: (r) => text(r.room || null) },
          { key: "max_marks", header: "Max marks", className: "text-right tabular-nums", render: (r) => text(r.max_marks) },
        ]}
      />
    </QueryBoundary>
  );
}
