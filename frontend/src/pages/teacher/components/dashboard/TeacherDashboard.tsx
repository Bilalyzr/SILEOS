/** /teacher/dashboard: the locked 3-band Canvas for a teacher, fed by ONE endpoint (GET /teacher/dashboard). */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { AccessDenied } from "@/auth/rbac/AccessDenied";
import { usePermission } from "@/auth/rbac/usePermission";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { hasPermission } from "@/config/permissions";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { AnalyticsGrid, CanvasHeader, ChartTile, ColSpan, DashboardError, KpiStrip } from "@/components/analytics/DashboardCanvas";
import { AttendanceChart } from "./AttendanceChart";
import { QueueCard, ScheduleCard } from "./Band3";
import { ScoreChart } from "./ScoreChart";
import { PERIOD_OPTIONS, greetingLine, num, subtitleLine, teacherKpis } from "./dashboard-helpers";
import type { Period, TeacherDashboardData } from "./dashboard-types";

export function TeacherDashboard() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const [period, setPeriod] = useState<Period>("today");
  const iid = ws?.institutionId;
  const q = useQuery({
    queryKey: ["teacher-dashboard", iid, period],
    enabled: !!iid,
    queryFn: async () => (await api.get<TeacherDashboardData>(`/institutions/${iid}/teacher/dashboard`, { params: { period } })).data,
  });

  if (loading || !ws) return <InfinityTrace label="Opening your teaching day" fullscreen />;
  if (!hasPermission(role, "academics.timetable.view")) return <AccessDenied permission="academics.timetable.view" />;

  const d = q.data;
  const bars = d?.attendance_by_course ?? [];
  const bands = d?.score_distribution ?? [];
  return (
    <CampusWorkspaceShell role={role} institutionId={ws.institutionId} institutionName={ws.institutionName}>
      <div className="space-y-6 px-5 py-5">
        <CanvasHeader<Period>
          title={greetingLine(d)}
          subtitle={subtitleLine(d)}
          range={period}
          onRangeChange={setPeriod}
          rangeOptions={PERIOD_OPTIONS}
          cta={{ label: "Mark Attendance", to: "/teacher/academics" }}
        />
        {q.isError ? <DashboardError what="your dashboard" error={q.error} onRetry={() => void q.refetch()} /> : null}
        <KpiStrip items={teacherKpis(d)} loading={q.isLoading} />
        <AnalyticsGrid>
          <ColSpan span={7}>
            <ChartTile title="Course-wise Attendance Overview" fixedHeight={240} loading={q.isLoading} empty={bars.length === 0}
              emptyMessage="No attendance recorded for this period yet.">
              <AttendanceChart data={bars} target={num(d?.target) || 75} />
            </ChartTile>
          </ColSpan>
          <ColSpan span={5}>
            <ChartTile title="Assessment Score Distribution" fixedHeight={240} loading={q.isLoading} empty={num(d?.scored_count) === 0}
              emptyMessage="Score bands appear once marks are entered.">
              <ScoreChart data={bands} />
            </ChartTile>
          </ColSpan>
        </AnalyticsGrid>
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
          <ScheduleCard schedule={d?.schedule ?? []} />
          <QueueCard queue={d?.queue ?? []} total={num(d?.queue_total)} />
        </div>
      </div>
    </CampusWorkspaceShell>
  );
}
