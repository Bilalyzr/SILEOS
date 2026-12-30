import * as React from "react";
import { BedDouble, BookOpen, Bus, CalendarCheck, ClipboardList, GraduationCap, IndianRupee, ShieldAlert, TrendingDown, TrendingUp, Users, type LucideIcon, Activity, Wrench } from "lucide-react";

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  /** Change against the previous period, e.g. "+4.2%". Drawn with an arrow. */
  delta?: string;
  deltaDirection?: "up" | "down";
  deltaTone?: "good" | "bad" | "neutral";
  /** Plain context line under the value (no arrow). */
  detail?: string;
  icon?: React.ReactNode;
  loading?: boolean;
}

const ICONS: [RegExp, LucideIcon][] = [
  [/roll call/i, CalendarCheck],
  [/maintenance|repair/i, Wrench],
  [/fee|collect|dues|balance|surplus|value|cost|billed/i, IndianRupee],
  [/attendance|renewal|today's class|classes/i, CalendarCheck],
  [/occupan|bed|room|hostel/i, BedDouble],
  [/route|fleet|seat utili|board|transport/i, Bus],
  [/alert|compliance|safety|overdue/i, ShieldAlert],
  [/approv|pending|task|grading|pass/i, ClipboardList],
  [/exam|cgpa|performance|score|subscription/i, GraduationCap],
  [/course|subject|assignment|notice/i, BookOpen],
  [/student|enrol|staff|seat|visitor/i, Users],
];
const TONES = { good: "text-emerald-700", bad: "text-rose-700", neutral: "text-slate-500" };

/** Every KPI card is the same height: one label row, one figure, one line of context. */
export function KpiCard({ label, value, delta, deltaDirection, deltaTone = "neutral", detail, icon, loading }: KpiCardProps) {
  const Fallback = ICONS.find(([re]) => re.test(label))?.[1] ?? Activity;
  // An arrow only where the figure really moved; otherwise the line is plain context.
  const Arrow = deltaDirection === "down" ? TrendingDown : deltaDirection === "up" ? TrendingUp : null;
  const title = typeof value === "string" ? value : undefined;
  return (
    <div className="flex h-full min-h-[126px] min-w-0 flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300/90" data-testid="kpi-card">
      <div className="flex items-center justify-between gap-2">
        <p title={label} className="kpi-label m-0 min-w-0 !whitespace-nowrap truncate text-xs font-medium text-slate-500">{label}</p>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C]" aria-hidden>
          {icon ?? <Fallback className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        </span>
      </div>
      {loading ? (
        <div className="h-8 w-24 animate-pulse rounded-lg bg-slate-100" />
      ) : (
        <p className="kpi-value m-0 truncate text-[26px] font-bold leading-tight tracking-tight tabular-nums text-slate-900" title={title}>{value}</p>
      )}
      <div className="h-4 min-w-0">
        {loading ? null : delta ? (
          <p className={`kpi-foot m-0 flex items-center gap-1 text-xs font-medium ${TONES[deltaTone]}`}>
            {Arrow ? <Arrow size={12} strokeWidth={1.75} className="shrink-0" /> : null} <span className="truncate" title={delta}>{delta}</span>
          </p>
        ) : detail ? (
          <p className="kpi-foot m-0 truncate text-xs tabular-nums text-slate-500" title={detail}>{detail}</p>
        ) : null}
      </div>
    </div>
  );
}
