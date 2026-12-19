/** Progress charts: score distribution histogram and attendance-vs-performance / term trend. */
import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ProgressAnalytics } from "./progress-types";

const COLORS = { copper: "#f97316", slate: "#475569", grid: "#e4e7ec" };
const TOOLTIP = { backgroundColor: "#fff", border: "1px solid #e4e7ec", borderRadius: 8, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" };
const ORDER = ["90+", "75–89", "60–74", "40–59", "<40"];

function Card({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-ink-900/10 bg-white p-4" aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-ink-900">{title}</h3>{actions}</div>
      {children}
    </section>
  );
}
const Empty = ({ text }: { text: string }) => <p className="flex h-[240px] items-center justify-center text-sm text-ink-500">{text}</p>;

export function DistributionChart({ data }: { data: ProgressAnalytics["distribution"] }) {
  const rows = ORDER.map((label) => ({ label, count: data.find((d) => d.label === label)?.count ?? 0 }));
  const has = rows.some((r) => r.count > 0);
  return (
    <Card title="Score distribution">
      {!has ? <Empty text="No scores recorded yet." /> : (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={rows} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={COLORS.grid} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={TOOLTIP} formatter={(v: number) => [v, "Students"]} />
            <Bar dataKey="count" name="Students" fill={COLORS.copper} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}

export function TrendChart({ batchTrend, termTrend }: { batchTrend: ProgressAnalytics["batch_trend"]; termTrend: ProgressAnalytics["term_trend"] }) {
  const [view, setView] = useState<"batch" | "month">("batch");
  const canMonth = termTrend.length >= 2;
  const mode = canMonth ? view : "batch";
  const toggle = canMonth ? (
    <div className="flex gap-1" role="group" aria-label="Trend view">
      {([["batch", "By batch"], ["month", "By month"]] as const).map(([k, l]) => (
        <button key={k} type="button" aria-pressed={mode === k} onClick={() => setView(k)}
          className={`rounded-pill px-3 py-1 text-xs font-medium ${mode === k ? "bg-ink-900 text-white" : "border border-ink-900/15 text-ink-800"}`}>{l}</button>
      ))}
    </div>
  ) : null;
  const hasBatch = batchTrend.some((b) => b.attendance !== null || b.performance !== null);

  return (
    <Card title="Attendance vs performance" actions={toggle}>
      {mode === "month" ? (
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={termTrend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${v}%`} />
            <Tooltip contentStyle={TOOLTIP} formatter={(v: number) => [`${v}%`, "Average"]} />
            <Area type="monotone" dataKey="average" name="Average" stroke={COLORS.copper} fill={COLORS.copper} fillOpacity={0.15} strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      ) : !hasBatch ? <Empty text="No attendance or score data yet." /> : (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={batchTrend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={COLORS.grid} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${v}%`} />
            <Tooltip contentStyle={TOOLTIP} formatter={(v: number) => `${v}%`} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="attendance" name="Attendance" fill={COLORS.copper} radius={[4, 4, 0, 0]} />
            <Bar dataKey="performance" name="Performance" fill={COLORS.slate} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}
