/** Term trajectory and subject mastery charts. Each chart is a direct child of ChartTile, which injects width/height. */
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import { AnalyticsGrid, ChartTile, ColSpan } from "@/components/analytics/DashboardCanvas";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { ChartSize } from "@/components/analytics";
import type { SubjectMastery, TermSummary } from "../exams/exam-calc";

const TICK = { fontSize: 12, fill: "#64748b" };
const MARGIN = { top: 8, right: 12, left: 0, bottom: 0 };

type Point = { label: string; percent: number };

function TermTrend({ data, width, height }: { data: Point[] } & ChartSize) {
  return (
    <LineChart width={width as number} height={height as number} data={data as unknown[]} margin={MARGIN}>
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={TICK} />
      <YAxis axisLine={false} tickLine={false} tick={TICK} width={40} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} />
      <Tooltip content={<ChartTooltip />} />
      <Line type="monotone" dataKey="percent" name="Score %" stroke="#ff751f" strokeWidth={2} dot />
    </LineChart>
  );
}

function MasteryBars({ data, width, height }: { data: Point[] } & ChartSize) {
  return (
    <BarChart width={width as number} height={height as number} data={data as unknown[]} margin={MARGIN}>
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={TICK} interval={0} />
      <YAxis axisLine={false} tickLine={false} tick={TICK} width={40} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} />
      <Tooltip content={<ChartTooltip />} cursor={{ fill: "#454c5810" }} />
      <Bar dataKey="percent" name="Mastery %" fill="#ff751f" radius={[6, 6, 0, 0]} maxBarSize={40} />
    </BarChart>
  );
}

export function ProgressCharts({ terms, subjects, loading }: { terms: TermSummary[]; subjects: SubjectMastery[]; loading: boolean }) {
  const termData = terms.map((t) => ({ label: t.term, percent: t.percent }));
  const subjectData = subjects.map((s) => ({ label: s.subject, percent: s.percent }));
  return (
    <AnalyticsGrid>
      <ColSpan span={6}>
        <ChartTile title="Score by term" loading={loading} empty={termData.length === 0} emptyMessage="No graded exams yet, so there is no trend to show.">
          <TermTrend data={termData} />
        </ChartTile>
      </ColSpan>
      <ColSpan span={6}>
        <ChartTile title="Subject mastery" loading={loading} empty={subjectData.length === 0} emptyMessage="No subject marks have been published yet.">
          <MasteryBars data={subjectData} />
        </ChartTile>
      </ColSpan>
    </AnalyticsGrid>
  );
}
