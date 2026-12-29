/** Hall ticket readiness (attendance and fees) and the upcoming exam timetable. */
import { Link } from "react-router-dom";
import { parentService } from "@/api/parent";
import { DataTable } from "@/components/shared/DataTable";
import type { ChildExam, ParentChild } from "@/types/parent";
import { day, Loaded, useChildQuery } from "./parts";
import { ReadinessCard } from "./ReadinessCard";

export function upcomingPapers(exams: ChildExam[], now = Date.now()) {
  return exams
    .flatMap((e) => e.papers.map((p, i) => ({ ...p, key: `${e.id}-${i}`, exam: e.name })))
    .filter((p) => new Date(p.ends_at || p.starts_at).getTime() >= now)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

export function ScheduleTab({ child }: { child: ParentChild }) {
  const readiness = useChildQuery(child, "exam-readiness", parentService.examReadiness);
  const exams = useChildQuery(child, "exams", parentService.exams);
  return (
    <div className="space-y-4">
      <Loaded query={readiness}>{(data) => <ReadinessCard data={data} />}</Loaded>
      <Loaded query={exams}>
        {(rows) => (
          <DataTable
            rows={upcomingPapers(rows)}
            rowKey={(p) => p.key}
            searchKeys={["exam", "subject"]}
            emptyTitle="No upcoming exams"
            columns={[
              { key: "exam", header: "Exam" },
              { key: "subject", header: "Subject" },
              { key: "starts_at", header: "Date and time", className: "tabular-nums", render: (p) => day(p.starts_at, "d MMM yyyy, h:mm a") },
              { key: "room", header: "Hall / room", render: (p) => p.room || "—" },
              { key: "seat_no", header: "Seat", className: "tabular-nums", render: (p) => p.seat_no || "—" },
              { key: "max_marks", header: "Max marks", className: "tabular-nums" },
            ]}
          />
        )}
      </Loaded>
      <p className="text-sm text-slate-500">Fee payments are on the <Link to="/parent/fees" className="underline">fees page</Link>.</p>
    </div>
  );
}
