/** Teacher Score Distribution — area chart (Recharts). */
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { TrendPoint } from "./dashboard-types";

const CHART_COLORS = {
  average: "#6366f1",
  graded: "#10b981",
};

export function ProgressTrend({ data }: { data: TrendPoint[] }) {
  if (data.length === 0) return null;

  // Pad data to ensure smooth curves
  const chartData = data.map((d) => ({
    term: d.term,
    average: d.average,
    graded: d.graded,
    total: d.total,
  }));

  return (
    <ResponsiveContainer width="100%" height={240} className="min-w-0">
      <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" />
        <XAxis
          dataKey="term"
          tick={{ fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(term) => (term.length > 8 ? term.slice(0, 8) + "…" : term)}
        />
        <YAxis
          domain={[0, "dataMax + 10"]}
          tick={{ fontSize: 10 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v}%`}
        />
        <Tooltip
          formatter={(value: number, name: string) => [
            value,
            name === "average" ? "Avg Score" : "Graded",
          ]}
          labelFormatter={(label) => label}
          contentStyle={{
            backgroundColor: "#fff",
            border: "1px solid #e4e7ec",
            borderRadius: 8,
            boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
          }}
        />
        <Area
          type="monotone"
          dataKey="average"
          stroke={CHART_COLORS.average}
          fill={CHART_COLORS.average}
          fillOpacity={0.15}
          strokeWidth={2}
        />
        <Area
          type="monotone"
          dataKey="graded"
          stroke={CHART_COLORS.graded}
          fill={CHART_COLORS.graded}
          fillOpacity={0.1}
          strokeWidth={2}
          strokeDasharray="5 5"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}