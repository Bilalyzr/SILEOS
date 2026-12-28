/** One subject's counts, with the daily class register. The campus records one mark a day, not one per subject. */
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { AttendanceView, SubjectAttendance } from "@/types/parent";
import { day } from "./parts";

/** register status → the badge tone it borrows and the word shown */
const MARKS: Record<string, [string, string]> = {
  present: ["done", "Present"],
  absent: ["rejected", "Absent"],
  late: ["pending", "Late"],
  excused: ["closed", "OD"],
};

export function SubjectDrawer({ subject, records, onClose }: { subject: SubjectAttendance | null; records: AttendanceView["records"]; onClose: () => void }) {
  return (
    <DetailDrawer open={!!subject} title={subject?.course_name ?? "Subject"} onClose={onClose}>
      {subject && (
        <p className="text-sm text-slate-600 tabular-nums">
          {subject.attended_sessions} attended of {subject.total_sessions} classes, {subject.od_excused_sessions ?? 0} on duty.
        </p>
      )}
      <h3 className="mt-4 text-sm font-semibold text-[#0F172A]">Daily class register</h3>
      <p className="text-xs text-slate-500">Marked once a day for the whole class, not separately for each subject.</p>
      {records.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No days have been marked yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {records.map((r) => {
            const [tone, label] = MARKS[r.status] ?? [r.status, r.status];
            return (
              <li key={r.day} className="flex items-center justify-between py-2 text-sm tabular-nums">
                {day(r.day, "EEE, d MMM yyyy")}
                <StatusBadge status={tone} label={label} />
              </li>
            );
          })}
        </ul>
      )}
    </DetailDrawer>
  );
}
