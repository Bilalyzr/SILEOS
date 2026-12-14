import { useState } from "react";
import type { RollCall } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { countStatuses, effective, type Draft } from "../rollcall-helpers";

/** Save marks, then lock and submit. The confirmation names who is absent without leave: they reach the Hostel Dashboard. */
export function RollLockBar({ call, draft, dirty, saving, locking, onSave, onLock }: { call: RollCall; draft: Draft; dirty: number; saving: boolean; locking: boolean; onSave: () => void; onLock: () => void }) {
  const [asking, setAsking] = useState(false);
  const counts = countStatuses(call.entries, draft);
  const absent = call.entries.filter((e) => effective(e, draft)?.status === "absent");
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-900/10 pt-3">
      <p className="text-sm text-ink-600">
        {counts.unmarked > 0 ? <><span className="tabular-nums">{counts.unmarked}</span> resident{counts.unmarked === 1 ? "" : "s"} still to mark.</> : "Everyone is marked."}
        {dirty > 0 && <> <span className="tabular-nums">{dirty}</span> unsaved change{dirty === 1 ? "" : "s"}.</>}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" disabled={dirty === 0 || saving} onClick={onSave}>{saving ? "Saving…" : "Save marks"}</Button>
        <Button disabled={counts.unmarked > 0 || locking || saving} title={counts.unmarked > 0 ? "Mark everyone first" : undefined} onClick={() => setAsking(true)}>Lock &amp; submit session</Button>
      </div>
      <ConfirmModal
        open={asking}
        danger={absent.length > 0}
        title="Lock this roll call?"
        message={
          absent.length
            ? `${absent.length} resident${absent.length === 1 ? " is" : "s are"} absent without leave: ${absent.map((e) => e.student_name ?? "Resident").join(", ")}. They will show as an alert on the Hostel Dashboard. A locked roll call cannot be changed.`
            : "Everyone is accounted for. A locked roll call cannot be changed."
        }
        confirmLabel="Lock & submit"
        pending={locking}
        onConfirm={() => { setAsking(false); onLock(); }}
        onCancel={() => setAsking(false)}
      />
    </div>
  );
}
