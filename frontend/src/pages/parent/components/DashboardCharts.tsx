/** Band 2: attendance by subject against the 75% line, and results term over term. */
import { AXIS, BAR, GRID, LINE, PALETTE } from "@/components/analytics/chartTheme";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import { AnalyticsGrid, ChartTile, ColSpan } from "@/components/analytics/DashboardCanvas";
import type { ParentDashboardData } from "@/types/parent";

const ORANGE = "#EA580C";
const short = (name: string) => (name.length > 14 ? `${name.slice(0, 13)}…` : name);

export function DashboardCharts({ data }: { data: ParentDashboardData }) {
  const cgpa = data.kpis.latest_score.kind === "CGPA";
  const subjects = data.subject_attendance.map((s) => ({ name: s.course_name, attendance: s.percentage }));
  const terms = data.term_performance.map((t) => ({ name: t.term, score: cgpa ? t.cgpa : t.percent }));
  const unit = (v: number) => (cgpa ? v.toFixed(2) : `${v}%`);
  return (
    <AnalyticsGrid>
      <ColSpan span={7}>
        <ChartTile title="Subject-wise Attendance Overview" fixedHeight={240} empty={subjects.length === 0} emptyMessage="No subject attendance yet.">
          <BarChart data={subjects} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="name" {...AXIS} tickFormatter={short} />
            <YAxis domain={[0, 100]} {...AXIS} />
            <Tooltip content={<ChartTooltip formatter={(v) => `${v}%`} />} />
            <ReferenceLine y={75} stroke={PALETTE.navy} strokeDasharray="4 4" label={{ value: "75% target", position: "insideTopRight", fontSize: 11 }} />
            <Bar dataKey="attendance" name="Attendance" fill={PALETTE.accent} {...BAR} />
          </BarChart>
        </ChartTile>
      </ColSpan>
      <ColSpan span={5}>
        <ChartTile title="Term Performance Progression" fixedHeight={240} empty={terms.length === 0} emptyMessage="No results published yet.">
          <AreaChart data={terms} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <defs>
              <linearGradient id="parentTerm" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={ORANGE} stopOpacity={0.14} />
                <stop offset="100%" stopColor={ORANGE} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="name" {...AXIS} tickFormatter={short} />
            <YAxis domain={[0, cgpa ? 10 : 100]} {...AXIS} />
            <Tooltip content={<ChartTooltip formatter={unit} />} />
            <Area {...LINE} dataKey="score" name={cgpa ? "CGPA" : "Average"} stroke={ORANGE} fill="url(#parentTerm)" />
          </AreaChart>
        </ChartTile>
      </ColSpan>
    </AnalyticsGrid>
  );
}
