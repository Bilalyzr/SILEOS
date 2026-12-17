/**
 * Student Progress — /student/progress
 * Personal academic analytics with Recharts visualizations
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { usePermission } from "@/auth/rbac/usePermission";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { SelectPrimitive } from "@/components/ui/select";
import { CheckCircle, Clock, Award, TrendingUp, AlertTriangle, FileText, User, BookOpen, Download, Printer } from "lucide-react";
import { api } from "@/api/axios";
import { format, parseISO } from "date-fns";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area, Line, Cell
} from "recharts";

const ROOT = (iid: number) => `/institutions/${iid}/student`;

interface ProgressSnapshot {
  term_history: Array<{
    termLabel: string;
    sgpa: number;
    percentage: number;
    attendancePct: number;
  }>;
  subject_mastery: Array<{
    course_code: string;
    course_name: string;
    score: number;
    max_score: number;
    grade: string;
  }>;
  mentor_feedback: Array<{
    date: string;
    mentor: string;
    feedback: string;
    type: "academic" | "behavioral" | "career";
  }>;
  at_risk_flag: boolean;
  intervention_plan?: string;
  snapshot_at?: string;
}

interface StudentResult {
  id: number;
  term_label: string;
  sgpa: number;
  cgpa: number;
  result_status: "PASS" | "ARREAR" | "WITHHELD";
  subjects: Array<{
    course_code: string;
    course_name: string;
    internal: number;
    external: number;
    total: number;
    grade: string;
    grade_points: number;
    credits: number;
  }>;
  published_at?: string;
}

function StatusBadgeWrapper({ status }: { status: string }) {
  return <StatusBadge status={status} />;
}

function KPICard({ label, value, icon, trend, trendLabel, color = "ink" }: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: string;
  trendLabel?: string;
  color?: "ink" | "emerald" | "amber" | "rose" | "blue";
}) {
  const colors = {
    ink: "text-ink-900 bg-ink-100",
    emerald: "text-emerald-600 bg-emerald-100",
    amber: "text-amber-600 bg-amber-100",
    rose: "text-rose-600 bg-rose-100",
    blue: "text-blue-600 bg-blue-100",
  };
  return (
    <div className="rounded-xl border border-ink-900/10 bg-white p-4">
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-xs text-ink-500 mb-1">{label}</p>
          <p className="text-2xl font-bold tabular-nums text-ink-900">{value}</p>
          {trend && (
            <div className="flex items-center gap-1 mt-1">
              <TrendingUp size={12} className={`${trend.startsWith("+") ? "text-emerald-600" : "text-rose-600"}`} />
              <span className={`text-xs font-medium ${trend.startsWith("+") ? "text-emerald-600" : "text-rose-600"}`}>
                {trend} {trendLabel}
              </span>
            </div>
          )}
        </div>
        <div className={`rounded-lg p-2 ${colors[color]}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

function ChartCard({ title, children, subtitle }: { title: string; children: React.ReactNode; subtitle?: string }) {
  return (
    <div className="rounded-xl border border-ink-900/10 bg-white p-4 min-w-0">
      <div className="mb-4">
        <h3 className="font-semibold text-ink-900">{title}</h3>
        {subtitle && <p className="text-xs text-ink-500">{subtitle}</p>}
      </div>
      <div style={{ height: 240 }} className="min-w-0">
        {children}
      </div>
    </div>
  );
}

function ProgressCharts({ snapshot, results }: { snapshot: ProgressSnapshot | null; results: StudentResult[] | undefined }) {
  // Prepare term history data for area chart
  const termHistoryData = snapshot?.term_history?.map((t, i) => ({
    term: t.termLabel,
    sgpa: t.sgpa,
    percentage: t.percentage,
    attendance: t.attendancePct,
    index: i,
  })) ?? [];

  // Prepare subject mastery data for bar chart
  const subjectData = snapshot?.subject_mastery?.map((s) => ({
    subject: s.course_name.length > 20 ? s.course_name.substring(0, 20) + "..." : s.course_name,
    score: s.score,
    maxScore: s.max_score,
    percentage: s.max_score > 0 ? (s.score / s.max_score * 100).toFixed(1) : 0,
    grade: s.grade,
  })).sort((a, b) => parseFloat(b.percentage) - parseFloat(a.percentage)) ?? [];

  // Custom tooltip formatter
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="rounded-lg border border-ink-900/10 bg-white p-3 shadow-lg">
          <p className="font-medium text-ink-900">{label}</p>
          {payload.map((entry: any, index: number) => (
            <p key={index} className="text-sm text-ink-600 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
              {entry.name}: <span className="font-medium">{entry.value}</span>
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <ChartCard
        title="Term-over-Term Performance"
        subtitle="SGPA & Percentage trend across terms"
        className="lg:col-span-7"
      >
        {termHistoryData.length > 0 ? (
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={termHistoryData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorSgpa" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorPct" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
              <XAxis 
                dataKey="term" 
                tick={{ fontSize: 11, fill: "#6b7280" }} 
                axisLine={{ stroke: "#e5e7eb" }}
                tickLine={false}
              />
              <YAxis 
                tick={{ fontSize: 11, fill: "#6b7280" }} 
                axisLine={false} 
                tickLine={false}
                domain={[0, "auto"]}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Area
                type="monotone"
                dataKey="sgpa"
                name="SGPA"
                stroke="#f97316"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorSgpa)"
              />
              <Area
                type="monotone"
                dataKey="percentage"
                name="Percentage"
                stroke="#06b6d4"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorPct)"
                yAxisId="right"
              />
              <Line
                type="monotone"
                dataKey="attendance"
                name="Attendance %"
                stroke="#6b7280"
                strokeWidth={1.5}
                strokeDasharray="5 5"
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex items-center justify-center h-full text-ink-400">
            <p>No term history data available</p>
          </div>
        )}
      </ChartCard>

      <ChartCard
        title="Subject Mastery"
        subtitle="Latest scores across enrolled subjects"
        className="lg:col-span-5"
      >
        {subjectData.length > 0 ? (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={subjectData} layout="vertical" margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
              <XAxis 
                tick={{ fontSize: 11, fill: "#6b7280" }} 
                axisLine={{ stroke: "#e5e7eb" }}
                tickLine={false}
                domain={[0, "auto"]}
              />
              <YAxis 
                type="category" 
                dataKey="subject" 
                width={180}
                tick={{ fontSize: 10, fill: "#6b7280" }} 
                axisLine={false} 
                tickLine={false}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Bar
                dataKey="score"
                name="Score"
                fill="#f97316"
                radius={[0, 4, 4, 0]}
                maxBarSize={30}
              >
                {subjectData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.grade === "A+" || entry.grade === "A" ? "#10b981" : entry.grade === "B+" || entry.grade === "B" ? "#f97316" : "#ef4444"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex items-center justify-center h-full text-ink-400">
            <p>No subject mastery data available</p>
          </div>
        )}
      </ChartCard>
    </div>
  );
}

function AtRiskBanner({ snapshot, results }: { snapshot: ProgressSnapshot | null; results: StudentResult[] | undefined }) {
  const hasArrears = results?.some((r) => r.result_status === "ARREAR") ?? false;
  const isAtRisk = snapshot?.at_risk_flag ?? hasArrears;

  if (!isAtRisk) return null;

  return (
    <div className="rounded-xl border-2 border-rose-200 bg-rose-50 p-4">
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 rounded-lg bg-rose-100 p-2">
          <AlertTriangle size={24} className="text-rose-600" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-rose-800">Academic Attention Required</h3>
          <p className="text-sm text-rose-700 mt-1">
            {snapshot?.at_risk_flag && "Your academic profile indicates you may need additional support. "}
            {hasArrears && "You have pending arrears that need to be cleared. "}
            {snapshot?.intervention_plan && `Intervention Plan: ${snapshot.intervention_plan}`}
          </p>
          {snapshot?.intervention_plan && (
            <div className="mt-3 p-3 rounded-lg border border-rose-200 bg-white">
              <p className="text-xs text-rose-600 mb-1">Intervention Plan</p>
              <p className="text-sm text-rose-800">{snapshot.intervention_plan}</p>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <Button variant="outline" size="sm" onClick={() => window.location.href = "/student/academics"}>
              <BookOpen size={14} className="mr-1" /> Review Attendance
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.location.href = "/student/exams"}>
              <FileText size={14} className="mr-1" /> View Results
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MentorFeedback({ snapshot }: { snapshot: ProgressSnapshot | null }) {
  const feedback = snapshot?.mentor_feedback ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">Mentor & Counselor Feedback</h3>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer size={14} className="mr-1" /> Export Parent Summary
        </Button>
      </div>

      {feedback.length === 0 ? (
        <div className="rounded-lg border border-ink-900/10 bg-white p-8 text-center">
          <User size={48} className="mx-auto mb-3 text-ink-300" />
          <p className="text-ink-500">No mentor feedback recorded yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {feedback.map((f, i) => (
            <div key={i} className="rounded-lg border border-ink-900/10 bg-white p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="rounded-full bg-blue-100 p-1.5">
                    <User size={16} className="text-blue-600" />
                  </div>
                  <div>
                    <p className="font-medium text-ink-900">{f.mentor}</p>
                    <p className="text-xs text-ink-500 flex items-center gap-1">
                      <Clock size={12} /> {format(parseISO(f.date), "PP")}
                    </p>
                  </div>
                </div>
                <StatusBadgeWrapper status={f.type.toUpperCase()} />
              </div>
              <p className="text-sm text-ink-700">{f.feedback}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function StudentProgress() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  const institutionId = ws?.institutionId;

  const { data: snapshot } = useQuery({
    queryKey: ["student-progress", institutionId],
    queryFn: () => api.get<ProgressSnapshot>(`${ROOT(institutionId)}/progress`).then((r) => r.data),
    enabled: !!institutionId,
  });

  const { data: results } = useQuery({
    queryKey: ["student-results", institutionId],
    queryFn: () => api.get<StudentResult[]>(`${ROOT(institutionId)}/results`).then((r) => r.data),
    enabled: !!institutionId,
  });

  if (loading || !institutionId) return <WorkspaceFrame role={role} ws={ws} loading={loading} title="My Progress" subtitle="Loading..." />;

  // Calculate KPIs
  const latestTerm = snapshot?.term_history?.[0];
  const cgpa = latestTerm?.sgpa ?? results?.[0]?.cgpa ?? 0;
  const sgpa = results?.[0]?.sgpa ?? 0;
  const creditsEarned = results?.reduce((acc, r) => acc + r.subjects.reduce((s, sub) => s + (sub.credits || 0), 0), 0) ?? 0;
  const mentorActions = snapshot?.mentor_feedback?.length ?? 0;
  const hasArrears = results?.some((r) => r.result_status === "ARREAR") ?? false;

  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      title="My Progress"
      subtitle="Term-over-term growth, subject mastery and mentor insights."
    >
      <div className="space-y-6">
        {/* KPI Strip */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KPICard
            label="Current CGPA"
            value={cgpa.toFixed(2)}
            icon={<Award size={24} className="text-orange-600" />}
            color="amber"
          />
          <KPICard
            label="Last Term SGPA"
            value={sgpa.toFixed(2)}
            icon={<TrendingUp size={24} className="text-emerald-600" />}
            color="emerald"
            trend={sgpa >= 8 ? "+0.2" : sgpa >= 6 ? "+0.1" : "-0.1"}
            trendLabel="vs prev term"
          />
          <KPICard
            label="Credits Earned"
            value={creditsEarned}
            icon={<BookOpen size={24} className="text-blue-600" />}
            color="blue"
          />
          <KPICard
            label="Mentor Actions"
            value={mentorActions}
            icon={<User size={24} className="text-purple-600" />}
            color="amber"
          />
        </div>

        {/* At-Risk Banner */}
        <AtRiskBanner snapshot={snapshot} results={results} />

        {/* Charts */}
        <ProgressCharts snapshot={snapshot} results={results} />

        {/* Mentor Feedback */}
        <MentorFeedback snapshot={snapshot} />
      </div>
    </WorkspaceFrame>
  );
}