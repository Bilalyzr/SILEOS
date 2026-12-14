import type { RollCallEntry, RollStatus } from "@/api/campus-hostel";
import { formatDate, formatTime } from "@/components/institutions/CampusOsPrimitives";
import { effective, isAway, type Mark } from "../rollcall-helpers";
import { RollStatusPills } from "./RollStatusPills";

/** One resident. A resident out on a gate pass is shown as on approved leave and cannot be marked here. */
export function RollRow({ entry, draft, readOnly, onChange }: { entry: RollCallEntry; draft: Mark | undefined; readOnly: boolean; onChange: (mark: Mark) => void }) {
  const name = entry.student_name ?? "Resident";
  const mark = draft ?? effective(entry, {});
  const away = isAway(entry);
  const back = entry.expected_return_at;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink-900/10 py-2 last:border-0">
      <div className="min-w-[9rem] flex-1">
        <p className="text-sm font-medium text-ink-900">{name}</p>
        <p className="text-xs text-ink-500">Room {entry.room_number}{entry.bed_code ? ` · bed ${entry.bed_code}` : ""}</p>
      </div>
      {away ? (
        <span
          className="rounded-full border border-sky-300 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800"
          title={back ? `Expected back ${formatDate(back)} ${formatTime(back)}` : "Out on an approved gate pass"}
        >
          On approved leave{back ? ` · back ${formatTime(back)}` : ""}
        </span>
      ) : (
        <>
          <RollStatusPills name={name} value={mark?.status ?? null} disabled={readOnly} onPick={(status: RollStatus) => onChange({ status, remarks: draft?.remarks ?? entry.remarks })} />
          {mark && mark.status !== "present" && (
            <input
              className="campus-select w-48"
              aria-label={`Remark for ${name}`}
              maxLength={200}
              placeholder="Remark"
              disabled={readOnly}
              value={mark.remarks}
              onChange={(e) => onChange({ status: mark.status, remarks: e.target.value })}
            />
          )}
        </>
      )}
    </li>
  );
}
