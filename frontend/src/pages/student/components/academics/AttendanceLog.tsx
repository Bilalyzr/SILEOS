/** Day-by-day attendance log built from the daily register. */
import { CalendarCheck } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState, fmtDate } from "./student-ui";
import type { DayRecord } from "./campus-api";

export function AttendanceLog({ records, days }: { records: readonly DayRecord[]; days: number }) {
  if (records.length === 0) {
    return <EmptyState icon={<CalendarCheck size={48} />} text={`No attendance was recorded for you in the last ${days} days.`} />;
  }
  return (
    <div className="overflow-hidden rounded-lg border border-ink-900/10 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-limestone-50 text-left text-ink-700">
          <tr><th className="p-3 font-semibold">Date</th><th className="p-3 font-semibold">Day</th><th className="p-3 font-semibold">Status</th></tr>
        </thead>
        <tbody>
          {records.map((r) => (
            <tr key={r.day} className="border-t border-ink-900/10">
              <td className="p-3 tabular-nums">{fmtDate(r.day)}</td>
              <td className="p-3 text-ink-600">{fmtDate(r.day, "EEEE")}</td>
              <td className="p-3"><StatusBadge status={r.status} label={r.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
