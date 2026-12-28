/** Two charts from published term results: score trend and latest-term subject mastery. */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ReactNode } from "react";
import { parentService } from "@/api/parent";
import type { ParentChild, TermResult } from "@/types/parent";
import { Loaded, Note, useChildQuery } from "./parts";
import { termFigures } from "./ReportCardsTab";

/** Oldest term first (the server sends newest first), with the average of its subjects. */
export function trend(results: TermResult[]) {
  return [...results]
    .reverse()
    .map((r) => ({ term: r.term_label, score: termFigures(r).percent ?? 0 }));
}

function Chart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-[#0F172A]">{title}</h3>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function AnalyticsTab({ child }: { child: ParentChild }) {
  const query = useChildQuery(child, "results", parentService.results);
  return (
    <Loaded query={query}>
      {(rows) => {
        if (rows.length === 0) return <Note>Charts appear once term results are published.</Note>;
        const scores = trend(rows);
        const latest = rows[0];
        return (
          <div className="grid gap-4 lg:grid-cols-2">
            <Chart title="Term-over-Term Score Trend">
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={scores}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="term" fontSize={12} />
                  <YAxis domain={[0, 100]} fontSize={12} />
                  <Tooltip />
                  <Area dataKey="score" name="Average %" stroke="#EA580C" fill="#FFEDD5" />
                </AreaChart>
              </ResponsiveContainer>
            </Chart>
            <Chart title={`Subject Mastery Comparison · ${latest.term_label}`}>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={latest.subjects}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="subject" fontSize={12} />
                  <YAxis domain={[0, 100]} fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="percentage" name="Score %" fill="#0F172A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Chart>
          </div>
        );
      }}
    </Loaded>
  );
}
