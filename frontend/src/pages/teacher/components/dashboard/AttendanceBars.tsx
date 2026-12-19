/** Teacher Attendance by Class — horizontal bar chart (Recharts). */
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import type { AttendanceBarItem } from "./dashboard-types";

const CHART_COLORS = {
  present: "#10b981",
  absent: "#ef4444",
  late: "#f59e0b",
  od: "#3b82f6",
};

export function AttendanceBars({ data }: { data: AttendanceBarItem[] }) {
  if (data.length === 0) return null;

  // Flatten data for stacked bar chart
  const chartData = data.map((d) => ({
    label: d.label,
    present: d.present,
    absent: Math.max(0, d.total - d.present),
    total: d.total,
  }));

  return (
    <ResponsiveContainer width="100%" height={240} className="min-w-0">
      <BarChart
        data={chartData}
        layout="vertical"
        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
      >
        <CartesianGrid strokeDasharray="3 3" horizontal={false} vertical stroke="#e4e7ec" />
        <XAxis type="number" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis
          dataKey="label"
          type="category"
          width={100}
          tick={{ fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          formatter={(value: number, name: string) => [
            value,
            name === "present" ? "Present" : name === "absent" ? "Absent" : name,
          ]}
          labelFormatter={(label) => label}
          contentStyle={{
            backgroundColor: "#fff",
            border: "1px solid #e4e7ec",
            borderRadius: 8,
            boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
          }}
        />
        <Bar dataKey="present" stackId="a" radius={[0, 4, 4, 0]}>
          {chartData.map((_, i) => (
            <Cell key={`present-${i}`} fill={CHART_COLORS.present} />
          ))}
        </Bar>
        <Bar dataKey="absent" stackId="a" radius={[4, 0, 0, 4]}>
          {chartData.map((_, i) => (
            <Cell key={`absent-${i}`} fill={CHART_COLORS.absent} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}