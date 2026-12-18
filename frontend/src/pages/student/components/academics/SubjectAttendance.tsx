import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import { api } from "@/api/axios";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState, fmtDate, QueryBoundary, Stat, studentRoot } from "./student-ui";

interface AttendanceSummary {
  id: number;
  course_id: number;
  course_code: string | null;
  course_name: string | null;
  total_sessions: number;
  attended_sessions: number;
  od_excused_sessions: number;
  percentage: number;
  min_required_pct: number;
  status: string;
  classes_needed_to_recover: number | null;
  last_calculated_at: string | null;
}

const num = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function SubjectAttendance({ institutionId }: { institutionId: number }) {
  const query = useQuery({
    queryKey: ["student-attendance", institutionId],
    queryFn: () => api.get<AttendanceSummary[]>(`${studentRoot(institutionId)}/attendance`).then((r) => r.data),
  });
  const [open, setOpen] = React.useState<AttendanceSummary | null>(null);
  const rows = Array.isArray(query.data) ? query.data : [];
  const overall = rows.length ? rows.reduce((a, b) => a + num(b.percentage), 0) / rows.length : 0;
  const attended = rows.reduce((a, b) => a + num(b.attended_sessions), 0);
  const total = rows.reduce((a, b) => a + num(b.total_sessions), 0);
  const od = rows.reduce((a, b) => a + num(b.od_excused_sessions), 0);
  const below = rows.filter((r) => num(r.percentage) < num(r.min_required_pct || 75)).length;

  return (
    <QueryBoundary query={query} label="your attendance">
      {rows.length === 0 ? (
        <EmptyState icon={<BookOpen size={48} />} text="Subject-wise attendance has not been published for you yet. Your daily register above is the live record." />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Overall %" value={`${overall.toFixed(1)}%`} />
            <Stat label="Classes attended / total" value={`${attended} / ${total}`} />
            <Stat label="OD / medical excused" value={od} />
            <Stat label="Subjects below minimum" value={below} tone="text-rose-600" />
          </div>
          <div className="space-y-3">
            {rows.map((subj) => {
              const pct = num(subj.percentage);
              const bar = pct >= 80 ? "bg-emerald-500" : pct >= 75 ? "bg-amber-500" : "bg-rose-500";
              const recover = num(subj.classes_needed_to_recover);
              return (
                <button
                  type="button"
                  key={subj.id}
                  className="block w-full rounded-lg border border-ink-900/10 bg-white p-4 text-left transition-colors hover:border-ink-900/20"
                  onClick={() => setOpen(subj)}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-ink-900">{subj.course_name || "Course"}</div>
                      <div className="text-xs text-ink-500">{subj.course_code || "—"}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-4">
                      <span className="text-sm font-medium tabular-nums text-ink-900">{pct.toFixed(1)}%</span>
                      <div className="h-2 w-32 overflow-hidden rounded-full bg-ink-100">
                        <div className={`h-full ${bar}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                      </div>
                      <StatusBadge status={subj.status} />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-600">
                    <span><strong>{num(subj.attended_sessions)}</strong> / {num(subj.total_sessions)} sessions</span>
                    <span>{num(subj.od_excused_sessions)} OD/Excused</span>
                    {recover > 0 && (
                      <span className="font-medium text-rose-600">
                        Attend next {recover} class{recover > 1 ? "es" : ""} to recover
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <DetailDrawer open={!!open} title={open?.course_name || "Attendance details"} onClose={() => setOpen(null)}>
        {open && (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><p className="text-xs text-ink-500">Total sessions</p><p className="font-bold text-ink-900">{num(open.total_sessions)}</p></div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><p className="text-xs text-ink-500">Attended</p><p className="font-bold text-emerald-600">{num(open.attended_sessions)}</p></div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><p className="text-xs text-ink-500">OD / excused</p><p className="font-bold text-ink-700">{num(open.od_excused_sessions)}</p></div>
            </div>
            <p className="text-sm text-ink-500">Minimum required: <strong className="text-ink-900">{num(open.min_required_pct)}%</strong></p>
            <p className="text-sm text-ink-500">Last calculated: <strong className="text-ink-900">{fmtDate(open.last_calculated_at, "PPp")}</strong></p>
          </div>
        )}
      </DetailDrawer>
    </QueryBoundary>
  );
}
