/** Attendance monitor: summary strip, subject progress and the day-by-day register. */
import { useState } from "react";
import { parentService } from "@/api/parent";
import type { AttendanceView, ParentChild, SubjectAttendance } from "@/types/parent";
import { Figure, Loaded, Note, useChildQuery } from "./parts";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { SubjectDrawer } from "./SubjectDrawer";

function Subjects({ data, open }: { data: AttendanceView; open: (s: SubjectAttendance) => void }) {
  if (data.subjects.length === 0) return <Note>No subject-wise attendance has been published yet.</Note>;
  return (
    <ul className="space-y-2">
      {data.subjects.map((s) => {
        const low = s.percentage < 75;
        return (
          <li key={s.course_id}>
            <button type="button" onClick={() => open(s)} className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#EA580C]">
              <span className="flex justify-between gap-3 text-sm font-semibold text-[#0F172A]">
                <span className="min-w-0 truncate">{s.course_name}</span>
                <span className={`tabular-nums ${low ? "text-red-600" : ""}`}>{s.percentage}%</span>
              </span>
              <span className="mt-2 block h-2 overflow-hidden rounded-full bg-slate-100">
                <span className={`block h-full ${low ? "bg-red-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(100, s.percentage)}%` }} />
              </span>
              {low && <span className="mt-1 block text-xs font-medium text-red-600">Below 75% · Needs {s.classes_needed ?? 0} classes to reach 75%</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function AttendanceTab({ child }: { child: ParentChild }) {
  const query = useChildQuery(child, "attendance", parentService.attendance);
  const [subject, setSubject] = useState<SubjectAttendance | null>(null);
  return (
    <Loaded query={query}>
      {(data) => (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Figure label="Overall %" value={data.recorded ? `${data.percent}%` : "Not recorded"} warn={data.recorded && data.percent < 75} />
            <Figure label="Present / Total Sessions" value={`${data.present} / ${data.total}`} />
            <Figure label="Absences This Month" value={data.absences_this_month} />
            <Figure label="Subjects Below 75%" value={data.below_75} warn={data.below_75 > 0} />
          </dl>
          <Subjects data={data} open={setSubject} />
          <AttendanceCalendar records={data.records} />
          <SubjectDrawer subject={subject} records={data.records} onClose={() => setSubject(null)} />
        </div>
      )}
    </Loaded>
  );
}
