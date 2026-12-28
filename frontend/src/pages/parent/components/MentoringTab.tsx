/** At-risk banner and the mentor's counselling notes, action items and follow-up dates. */
import { parentService } from "@/api/parent";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { ParentChild } from "@/types/parent";
import { day, Loaded, Note, useChildQuery } from "./parts";

export function MentoringTab({ child }: { child: ParentChild }) {
  const query = useChildQuery(child, "mentoring", parentService.mentoring);
  return (
    <Loaded query={query}>
      {(data) => (
        <div className="space-y-3">
          {data.at_risk && (
            <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <strong>Academic support is active for {child.name}.</strong> {data.plan}
            </p>
          )}
          {data.entries.length === 0 && <Note>No mentor remarks have been recorded.</Note>}
          {data.entries.map((e) => (
            <article key={e.id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#0F172A]">{e.mentor} · {day(e.date)}</p>
                <StatusBadge status={e.status} label={e.status.replace("_", " ")} />
              </header>
              <p className="mt-2">{e.reason}</p>
              {e.notes && <p className="mt-1">{e.notes}</p>}
              {e.action_plan && <p className="mt-2"><span className="font-medium">Action plan:</span> {e.action_plan}</p>}
              {e.follow_up_on && <p className="mt-1 tabular-nums"><span className="font-medium">Follow-up:</span> {day(e.follow_up_on)}</p>}
            </article>
          ))}
        </div>
      )}
    </Loaded>
  );
}
