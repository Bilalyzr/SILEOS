/** Attendance tab: live overall %, 75% calculator, subject-wise breakdown (when published) and a day-by-day log. */
import * as React from "react";
import { combineQueries, EmptyState, QueryBoundary } from "./student-ui";
import { useAttendanceDays, useMyBatches } from "./campus-api";
import { summarize } from "./attendance-utils";
import { AttendanceLog } from "./AttendanceLog";
import { AttendanceOverview } from "./AttendanceOverview";
import { SubjectAttendance } from "./SubjectAttendance";
import { BookOpen } from "lucide-react";

function useRegister(institutionId: number) {
  const { query, batches } = useMyBatches(institutionId);
  const register = useAttendanceDays(institutionId, batches[0]?.id);
  const totals = React.useMemo(() => summarize(register.records), [register.records]);
  return { query, batches, register, totals };
}

/** Overview + subject-wise section. */
export function AttendanceTracker({ institutionId }: { institutionId: number }) {
  const { query, batches, register, totals } = useRegister(institutionId);
  const boundary = combineQueries(query, register);
  return (
    <div className="space-y-6">
      <QueryBoundary query={boundary} label="your attendance">
        {batches.length === 0 ? (
          <EmptyState icon={<BookOpen size={48} />} text="You are not in a batch yet, so no attendance register applies to you." />
        ) : (
          <AttendanceOverview totals={totals} days={register.days} />
        )}
      </QueryBoundary>
      <section aria-label="Subject-wise attendance" className="space-y-3">
        <h3 className="font-semibold text-ink-900">Subject-wise attendance</h3>
        <SubjectAttendance institutionId={institutionId} />
      </section>
    </div>
  );
}

/** Log tab. */
export function AttendanceLogTab({ institutionId }: { institutionId: number }) {
  const { query, register } = useRegister(institutionId);
  const boundary = combineQueries(query, register);
  return (
    <QueryBoundary query={boundary} label="your attendance log">
      <AttendanceLog records={register.records} days={register.days} />
    </QueryBoundary>
  );
}
