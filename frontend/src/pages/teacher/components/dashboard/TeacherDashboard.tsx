/** /teacher/dashboard: "My teaching day" on the 3-band Canvas, from the real teacher endpoints. */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { AccessDenied } from "@/auth/rbac/AccessDenied";
import { usePermission } from "@/auth/rbac/usePermission";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { useAuthStore } from "@/store/auth";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { hasPermission } from "@/config/permissions";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { ActionsCard } from "./ActionsCard";
import { AttendanceBars } from "./AttendanceBars";
import { ProgressTrend } from "./ProgressTrend";
import { TodayCard } from "./TodayCard";
import {
  teacherKpis,
  teacherAttendanceBars,
  listSchedule,
  listActions,
  listNotices,
} from "./dashboard-helpers";
import {
  CanvasHeader,
  KpiStrip,
  AnalyticsGrid,
  ChartTile,
  ColSpan,
  DashboardError,
} from "@/components/analytics/DashboardCanvas";
import type { TeacherTodayPayload, TeacherAttendanceRow, TeacherProgressSnapshot } from "./dashboard-types";

const root = (iid: number) => `/institutions/${iid}`;

export function TeacherDashboard() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const iid = ws?.institutionId;
  const account = useAuthStore((s) => s.user);

  // Teacher-specific /today endpoint that returns timetable, notices, actions
  const today = useQuery({
    queryKey: ["teacher-day", iid],
    enabled: !!iid,
    queryFn: async () => (await api.get<TeacherTodayPayload>(`${root(iid!)}/teacher/today`)).data,
  });

  // Teacher attendance summary per class
  const attendance = useQuery({
    queryKey: ["teacher-attendance", iid],
    enabled: !!iid,
    queryFn: async () => (await api.get<TeacherAttendanceRow[]>(`${root(iid!)}/teacher/attendance`)).data,
  });

  // Teacher progress snapshot
  const progress = useQuery({
    queryKey: ["teacher-progress-snap", iid],
    enabled: !!iid,
    queryFn: async () => (await api.get<TeacherProgressSnapshot>(`${root(iid!)}/teacher/progress`)).data,
  });

  if (loading || !ws) return <InfinityTrace label="Opening your teaching day" fullscreen />;
  if (!hasPermission(role, "academics.timetable.view")) return <AccessDenied permission="academics.timetable.view" />;

  const d = today.data;
  const bars = teacherAttendanceBars(attendance.data);
  const kpis = teacherKpis(today.data, attendance.data, progress.data);
  const schedule = listSchedule(today.data);
  const actions = listActions(today.data);
  const notices = listNotices(today.data);

  const errors = [
    ["your day", today],
    ["attendance", attendance],
    ["progress", progress],
  ] as const;

  const name = d?.greeting ? "" : account?.first_name || account?.display_name;

  return (
    <CampusWorkspaceShell role={role} institutionId={ws.institutionId} institutionName={ws.institutionName}>
      <div className="space-y-6 px-5 py-5">
        <CanvasHeader
          title="My teaching day"
          subtitle={`${d?.greeting ?? "Good morning"}${name ? `, ${name}` : ""}. ${d?.headline ?? "Today's classes, grading and notices."}`}
          range="30D"
        />
        {errors.map(([what, q]) => q.isError ? <DashboardError key={what} what={what} error={q.error} onRetry={() => void q.refetch()} /> : null)}
        <KpiStrip items={kpis} loading={today.isLoading} />
        <AnalyticsGrid>
          <ColSpan span={6}>
            <ChartTile
              title="Attendance by class"
              loading={attendance.isLoading}
              empty={bars.length === 0}
              emptyMessage="No attendance has been recorded for your classes yet."
            >
              <AttendanceBars data={bars} />
            </ChartTile>
          </ColSpan>
          <ColSpan span={6}>
            <ChartTile
              title="Score distribution"
              loading={progress.isLoading}
              empty={true}
              emptyMessage="Term score distribution will appear here when results are published."
            >
              <ProgressTrend data={[]} />
            </ChartTile>
          </ColSpan>
        </AnalyticsGrid>
        <TodayCard schedule={schedule} notices={notices} />
        <ActionsCard actions={actions} />
      </div>
    </CampusWorkspaceShell>
  );
}