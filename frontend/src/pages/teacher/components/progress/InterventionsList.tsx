/** "Interventions" section: status filter pills and the full list with status controls. */
import { useState } from "react";
import { CampusOsEmpty } from "@/components/institutions/CampusOsPrimitives";
import { formatDate } from "./progress-helpers";
import { STATUS_LABELS, type Intervention, type InterventionStatus } from "./progress-types";
import { StatusButtons } from "./StatusButtons";

type Filter = InterventionStatus | "all";
const FILTERS: { key: Filter; label: string }[] = [{ key: "all", label: "All" }, { key: "open", label: STATUS_LABELS.open }, { key: "in_progress", label: STATUS_LABELS.in_progress }, { key: "resolved", label: STATUS_LABELS.resolved }];

export function InterventionsList({ iid, items }: { iid: number; items: readonly Intervention[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const count = (f: Filter) => items.filter((i) => f === "all" || i.status === f).length;
  const rows = items.filter((i) => filter === "all" || i.status === filter);
  return (
    <section className="space-y-3" aria-label="Interventions">
      <h2 className="text-base font-semibold text-ink-900">Interventions</h2>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Intervention status filter">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)}
            className={`rounded-pill px-3 py-1 text-xs font-medium ${filter === f.key ? "bg-ink-900 text-white" : "border border-ink-900/15 bg-white text-ink-800"}`}>
            {f.label} <span className="tabular-nums">({count(f.key)})</span>
          </button>
        ))}
      </div>
      {rows.length === 0 ? <CampusOsEmpty title="No interventions" description="Interventions you log for at-risk students appear here." /> : (
        <ul className="space-y-2" aria-label="Intervention list">
          {rows.map((i) => (
            <li key={i.id} className="space-y-2 rounded-xl border border-ink-900/10 bg-white p-4 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold text-ink-900">{i.student_name}</span>
                <span className="text-xs tabular-nums text-ink-500">Logged {formatDate(i.created_at)}{i.follow_up_on ? ` · Follow-up ${formatDate(i.follow_up_on)}` : ""}</span>
              </div>
              <p className="text-ink-800">{i.trigger_reason}</p>
              {i.notes ? <p className="text-ink-600">{i.notes}</p> : null}
              <p className="text-xs text-ink-500">Plan: {i.action_plan}</p>
              <StatusButtons iid={iid} item={i} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
