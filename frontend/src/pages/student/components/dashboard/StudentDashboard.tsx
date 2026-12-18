/** /student/dashboard: "My campus day" on the 3-band canvas, from the real student endpoints. */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { AccessDenied } from "@/auth/rbac/AccessDenied";
import { usePermission } from "@/auth/rbac/usePermission";
import { AnalyticsGrid, CanvasHeader, ChartTile, ColSpan, DashboardError, KpiStrip } from "@/components/analytics/DashboardCanvas";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { useAuthStore } from "@/store/auth";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { hasPermission } from "@/config/permissions";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { ActionsCard } from "./ActionsCard";
import { AttendanceBars } from "./AttendanceBars";
import { ProgressTrend } from "./ProgressTrend";
import { TodayCard } from "./TodayCard";
import { attendanceBars, blueprintKpis, list, termTrend } from "./dashboard-helpers";
import type { AssignmentRow, AttendanceRow, FeeAccounts, ProgressSnapshot, TodayAction, TodayNotice, TodayPayload, TodayScheduleItem } from "./dashboard-types";

const root = (iid: number) => `/institutions/${iid}`;

export function StudentDashboard() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const iid = ws?.institutionId;
  const account = useAuthStore((s) => s.user);
  const today = useQuery({ queryKey: ["student-day", iid], enabled: !!iid, queryFn: async () => (await api.get<TodayPayload>(`${root(iid!)}/today`)).data });
  const attendance = useQuery({ queryKey: ["student-attendance", iid], enabled: !!iid, queryFn: async () => (await api.get<AttendanceRow[]>(`${root(iid!)}/student/attendance`)).data });
  const progress = useQuery({ queryKey: ["student-progress-snap", iid], enabled: !!iid, queryFn: async () => (await api.get<ProgressSnapshot>(`${root(iid!)}/student/progress`)).data });

  const assignments = useQuery({ queryKey: ["student-assignments", iid], enabled: !!iid, queryFn: async () => (await api.get<AssignmentRow[]>(`${root(iid!)}/student/assignments`)).data });
  const fees = useQuery({ queryKey: ["student-fee-accounts", iid], enabled: !!iid, queryFn: async () => (await api.get<FeeAccounts>(`${root(iid!)}/fees/me`)).data });

  if (loading || !ws) return <InfinityTrace label="Opening your campus day" fullscreen />;
  if (!hasPermission(role, "academics.timetable.view")) return <AccessDenied permission="academics.timetable.view" />;

  const d = today.data;
  const bars = attendanceBars(attendance.data);
  const trend = termTrend(progress.data);
  const name = d?.student?.first_name || account?.first_name || account?.display_name;
  const actions = list<TodayAction>(d?.actions), schedule = list<TodayScheduleItem>(d?.schedule), notices = list<TodayNotice>(d?.notices);
  const errors = [["your day", today], ["attendance", attendance], ["progress", progress], ["assignments", assignments], ["fees", fees]] as const;
  const kpis = blueprintKpis({ metrics: d?.metrics, attendance: attendance.data, progress: progress.data, assignments: assignments.data, fees: fees.data });
  return (
    <CampusWorkspaceShell role={role} institutionId={ws.institutionId} institutionName={ws.institutionName}>
      <div className="space-y-6 px-5 py-5">
        <CanvasHeader title="My campus day" subtitle={`${d?.greeting ?? "Welcome"}${name ? `, ${name}` : ""}. ${d?.headline ?? "Today's classes, tasks and notices."}`} range="30D" />
        {errors.map(([what, q]) => q.isError ? <DashboardError key={what} what={what} error={q.error} onRetry={() => void q.refetch()} /> : null)}
        <KpiStrip items={kpis} loading={today.isLoading} />
        <AnalyticsGrid>
          <ColSpan span={6}>
            <ChartTile title="Attendance by subject" loading={attendance.isLoading} empty={bars.length === 0} emptyMessage="No attendance has been recorded for you yet.">
              <AttendanceBars data={bars} />
            </ChartTile>
          </ColSpan>
          <ColSpan span={6}>
            <ChartTile title="Results by term" loading={progress.isLoading} empty={trend.length === 0} emptyMessage="No term results have been published yet.">
              <ProgressTrend data={trend} />
            </ChartTile>
          </ColSpan>
        </AnalyticsGrid>
        <div className="grid gap-6 lg:grid-cols-2">
          <ActionsCard actions={actions} />
          <TodayCard schedule={schedule} notices={notices} />
        </div>
      </div>
    </CampusWorkspaceShell>
  );
}
