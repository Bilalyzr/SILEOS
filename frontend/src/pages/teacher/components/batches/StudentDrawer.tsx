/** Student Academic Drawer — strictly read-only: attendance, marks, guardian contact, mentor notes. */
import { useQuery } from "@tanstack/react-query";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { ProgressBar } from "../courses/Fields";
import { batchKeys, fetchStudent } from "./batches-api";
import { fmtNum, fmtPct, formatDate } from "./batches-helpers";
import type { RosterStudent, StudentAcademic } from "./batches-types";

const STATUS_LABELS = { open: "Open", in_progress: "In progress", resolved: "Resolved" } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">{title}</h3>{children}</section>;
}

function Body({ s }: { s: StudentAcademic }) {
  const c = s.attendance_counts;
  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-700">{s.batch_name} · Roll <span className="tabular-nums">{s.roll_number}</span> · Average <span className="tabular-nums">{fmtNum(s.average)}</span></p>
      {s.at_risk ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">At risk: {s.risk_reasons.join("; ")}</p> : null}
      <Section title="Attendance">
        <ProgressBar pct={s.attendance_pct ?? 0} label={s.attendance_pct === null ? "No attendance recorded" : `${fmtPct(s.attendance_pct)} attendance`} />
        <dl className="grid grid-cols-4 gap-2 text-center text-xs">
          {([["Present", c.present], ["Absent", c.absent], ["Late", c.late], ["Excused", c.excused]] as const).map(([l, n]) => (
            <div key={l} className="rounded-lg border border-ink-900/10 bg-white py-2"><dt className="text-ink-500">{l}</dt><dd className="text-base font-semibold tabular-nums text-ink-900">{n}</dd></div>
          ))}
        </dl>
        {s.recent_absences.length ? <p className="text-xs text-ink-600">Recent absences: <span className="tabular-nums">{s.recent_absences.map(formatDate).join(", ")}</span></p> : null}
      </Section>
      <Section title="Recent marks">
        {s.recent_marks.length === 0 ? <p className="text-sm text-ink-500">No marks recorded yet.</p> : (
          <ul className="divide-y divide-ink-900/10 rounded-lg border border-ink-900/10 bg-white" aria-label="Recent marks">
            {s.recent_marks.map((m, i) => (
              <li key={`${m.title}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 truncate text-ink-900">{m.title}<span className="ml-2 text-xs text-ink-500">{formatDate(m.date)}</span></span>
                <span className="shrink-0 tabular-nums text-ink-800">{m.score}/{m.max} · {fmtPct(m.pct)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Guardian contact">
        {s.guardian ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-ink-900/10 bg-white px-3 py-2 text-sm">
            <span><span className="font-medium text-ink-900">{s.guardian.name}</span> <span className="text-ink-500">({s.guardian.relation})</span><br /><span className="tabular-nums text-ink-700">{s.guardian.phone}</span></span>
            <StatusBadge status={s.guardian.verified ? "verified" : "unverified"} label={s.guardian.verified ? "Verified" : "Unverified"} />
          </div>
        ) : <p className="text-sm text-ink-500">No guardian contact on file.</p>}
      </Section>
      <Section title="Mentor notes">
        {s.mentor_notes.length === 0 ? <p className="text-sm text-ink-500">No mentor notes yet.</p> : (
          <ul className="space-y-2" aria-label="Mentor notes">
            {s.mentor_notes.map((n) => (
              <li key={n.id} className="rounded-lg border border-ink-900/10 bg-white px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2"><span className="font-medium text-ink-900">{n.trigger_reason}</span><StatusBadge status={n.status} label={STATUS_LABELS[n.status]} /></div>
                {n.notes ? <p className="mt-1 text-ink-700">{n.notes}</p> : null}
                <p className="mt-1 text-xs text-ink-500">Plan: {n.action_plan} · Logged <span className="tabular-nums">{formatDate(n.created_at)}</span></p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

export function StudentDrawer({ iid, student, onClose }: { iid: number; student: RosterStudent | null; onClose: () => void }) {
  const q = useQuery({ queryKey: batchKeys.student(iid, student?.member_id ?? 0), queryFn: () => fetchStudent(iid, student!.member_id), enabled: student !== null });
  return (
    <DetailDrawer open={student !== null} onClose={onClose} title={student ? student.name : "Student"}>
      {q.isLoading ? <CampusOsLoading label="Loading student record" /> : q.isError ? (
        <CampusOsError message={errorMessage(q.error, "The student record could not be loaded.")} retry={() => void q.refetch()} />
      ) : q.data ? <Body s={q.data} /> : null}
    </DetailDrawer>
  );
}
