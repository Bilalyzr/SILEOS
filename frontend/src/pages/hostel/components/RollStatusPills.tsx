import type { RollStatus } from "@/api/campus-hostel";
import { MARKABLE, STATUS_LABEL } from "../rollcall-helpers";

const ON: Record<string, string> = {
  present: "bg-emerald-600 text-white border-emerald-600",
  absent: "bg-rose-600 text-white border-rose-600",
  late: "bg-amber-500 text-white border-amber-500",
  sick_bay: "bg-violet-600 text-white border-violet-600",
};

/** One-click status choice for a resident. Clicking the chosen pill again does nothing; marks are replaced, not cleared. */
export function RollStatusPills({ name, value, disabled, onPick }: { name: string; value: RollStatus | null; disabled: boolean; onPick: (status: RollStatus) => void }) {
  return (
    <div role="radiogroup" aria-label={`Status of ${name}`} className="flex flex-wrap gap-1">
      {MARKABLE.map((status) => {
        const chosen = value === status;
        return (
          <button
            key={status}
            type="button"
            role="radio"
            aria-checked={chosen}
            disabled={disabled}
            onClick={() => onPick(status)}
            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50 ${chosen ? ON[status] : "border-ink-900/20 bg-white text-ink-700 hover:bg-ink-900/5"}`}
          >
            {STATUS_LABEL[status]}
          </button>
        );
      })}
    </div>
  );
}
