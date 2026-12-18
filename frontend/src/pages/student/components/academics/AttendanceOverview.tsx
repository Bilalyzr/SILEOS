/** Overall attendance from the real daily register (GET /academics?batch_id&day), with the 75% warning and classes-needed calculator. */
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Stat } from "./student-ui";
import { classesCanSkip, classesNeeded, TARGET_PCT, type AttendanceTotals } from "./attendance-utils";

export function AttendanceOverview({ totals, days }: { totals: AttendanceTotals; days: number }) {
  const { pct, attended, total } = totals;
  const low = pct !== null && pct < TARGET_PCT;
  const need = classesNeeded(attended, total);
  const skip = classesCanSkip(attended, total);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={`Attendance (last ${days} days)`} value={pct === null ? "—" : `${pct.toFixed(1)}%`} tone={low ? "text-rose-600" : "text-ink-900"} />
        <Stat label="Attended / counted days" value={`${attended} / ${total}`} />
        <Stat label="Absent days" value={totals.absent} tone={totals.absent ? "text-rose-600" : "text-ink-900"} />
        <Stat label="Excused days" value={totals.excused} />
      </div>
      {pct === null ? null : low ? (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertTriangle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
          <p>
            Your attendance is below {TARGET_PCT}%. Attend the next <strong>{need}</strong> class{need === 1 ? "" : "es"} in a row to reach {TARGET_PCT}%
            <span className="text-rose-700"> (need = ⌈(0.75 × {total} − {attended}) ÷ 0.25⌉).</span>
          </p>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
          <p>You are above {TARGET_PCT}%. You can miss up to <strong>{skip}</strong> more class{skip === 1 ? "" : "es"} and stay at or above {TARGET_PCT}%.</p>
        </div>
      )}
      <p className="text-xs text-ink-500">Present and late days count as attended; excused days are not counted. The register is kept per day for your batch, not per subject.</p>
    </div>
  );
}
