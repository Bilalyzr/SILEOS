/** Priority Action Queue — pending grading + student OD approvals. */
import { Link } from "react-router-dom";
import { AlertCircle, Clock, CheckCircle, FileText, UserCheck } from "lucide-react";
import type { TodayAction } from "./dashboard-types";

const ICON_MAP: Record<string, typeof AlertCircle> = {
  grading_pending: FileText,
  attendance_pending: Clock,
  student_at_risk: AlertCircle,
  attendance_below_threshold: AlertCircle,
  od_approval: UserCheck,
};

const PRIORITY_TONE: Record<string, string> = {
  urgent: "border-rose-500 bg-rose-50 text-rose-800",
  high: "border-amber-500 bg-amber-50 text-amber-800",
  normal: "border-blue-500 bg-blue-50 text-blue-800",
  low: "border-slate-500 bg-slate-50 text-slate-700",
};

const PRIORITY_LABEL: Record<string, string> = {
  urgent: "Urgent",
  high: "High",
  normal: "Normal",
  low: "Low",
};

type Priority = "urgent" | "high" | "normal" | "low";

function getPriority(a: TodayAction): Priority {
  return (a.priority as Priority) ?? "normal";
}

export function ActionsCard({ actions }: { actions: TodayAction[] }) {
  if (actions.length === 0) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <div className="flex items-center gap-2 text-emerald-700">
          <CheckCircle size={18} className="shrink-0" />
          <span className="text-sm font-medium">All caught up — no priority actions right now.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
      <h3 className="text-sm font-semibold text-ink-strong flex items-center gap-2">
        <AlertCircle size={14} className="text-amber-600" />
        Priority actions
      </h3>
      <p className="mt-1 text-xs text-ink-500">
        Top 5 — pending grading, attendance &amp; OD approvals
      </p>
      <ul className="mt-3 space-y-2">
        {actions.map((a) => {
          const Icon = ICON_MAP[a.kind] || AlertCircle;
          const priority = getPriority(a);
          return (
            <li key={a.id} className="flex items-start gap-3">
              <Icon size={14} className={`shrink-0 mt-0.5 ${PRIORITY_TONE[priority].split(" ")[2]}`} />
              <div className="flex-1 min-w-0">
                <Link
                  to={a.href || "#"}
                  className="text-sm font-medium text-ink-800 hover:text-ink-600 truncate block"
                >
                  {a.title}
                </Link>
                <p className="mt-0.5 text-xs text-ink-500 truncate">{a.detail}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${PRIORITY_TONE[priority]}`}
                  >
                    {PRIORITY_LABEL[priority]}
                  </span>
                  {a.due_at && (
                    <span className="text-[10px] text-ink-400">
                      Due {new Date(a.due_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                    </span>
                  )}
                </div>
              </div>
              {a.cta_label && a.href && (
                <Link
                  to={a.href}
                  className="shrink-0 dash-cta-ghost text-xs px-2 py-1"
                >
                  {a.cta_label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}