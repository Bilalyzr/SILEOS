import type { RollCallEntry } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { effective, floors, isAway, markRemainingPresent, type Draft, type Mark } from "../rollcall-helpers";
import { RollRow } from "./RollRow";

/** Residents grouped by floor, each floor with its own "mark all remaining present". */
export function RollGrid({ entries, floorFilter, draft, readOnly, onMark, onMarkAll }: { entries: readonly RollCallEntry[]; floorFilter: string; draft: Draft; readOnly: boolean; onMark: (memberId: number, mark: Mark) => void; onMarkAll: (next: Draft) => void }) {
  const shown = entries.filter((e) => floorFilter === "" || e.floor === floorFilter);
  if (shown.length === 0) return <p className="text-sm text-ink-500">No residents in this block{floorFilter ? " on this floor" : ""}.</p>;
  return (
    <div className="space-y-5">
      {floors(shown).map((floor) => {
        const group = shown.filter((e) => e.floor === floor);
        const remaining = group.filter((e) => !isAway(e) && !effective(e, draft)).length;
        return (
          <section key={floor || "none"} aria-label={floor ? `Floor ${floor}` : "Residents"}>
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-sm font-semibold">{floor ? `Floor ${floor}` : "Residents"} <span className="font-normal tabular-nums text-ink-500">({group.length})</span></h3>
              {!readOnly && (
                <Button size="sm" variant="outline" disabled={remaining === 0} onClick={() => onMarkAll(markRemainingPresent(group, draft))}>
                  Mark all remaining present ({remaining})
                </Button>
              )}
            </div>
            <ul>
              {group.map((entry) => (
                <RollRow key={entry.member_id} entry={entry} draft={draft[entry.member_id]} readOnly={readOnly} onChange={(mark) => onMark(entry.member_id, mark)} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
