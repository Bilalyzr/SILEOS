import * as React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

export interface ActionStripItem {
  id: React.Key;
  primary: string;
  secondary?: string;
  status?: React.ReactNode;
  /** An optional quick action (a button or link). */
  action?: React.ReactNode;
}

export function ActionStripCard({ title, viewAllTo, viewAllLabel = "View all →", items, emptyMessage = "Nothing pending." }: {
  title: string;
  viewAllTo?: string;
  viewAllLabel?: string;
  /** Top 5 rows maximum: extra rows are dropped. */
  items: readonly ActionStripItem[];
  emptyMessage?: string;
}) {
  const top = items.slice(0, 5);
  return (
    <div className="flex h-full min-w-0 flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300/90" data-testid="action-strip">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-[15px] font-semibold text-slate-900" title={title}>{title}</h3>
          {items.length > 0 ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600">{items.length}</span> : null}
        </div>
        {viewAllTo ? <Link to={viewAllTo} className="shrink-0 text-xs font-medium text-[#EA580C] hover:text-[#C2410C]">{viewAllLabel}</Link> : null}
      </div>
      {top.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">{emptyMessage}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {top.map((item) => (
            <li key={String(item.id)} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 text-sm transition-colors hover:bg-slate-50/80">
              <span className="min-w-0">
                <span className="block truncate font-medium text-slate-900" title={item.primary}>{item.primary}</span>
                {item.secondary ? <span className="block truncate text-xs text-slate-500" title={item.secondary}>{item.secondary}</span> : null}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {item.status}
                {item.action ?? <ChevronRight size={14} strokeWidth={1.75} className="text-slate-400" aria-hidden />}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
