import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type RollCall } from "@/api/campus-hostel";
import { usePermission } from "@/auth/rbac/usePermission";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { changes, type Draft } from "../rollcall-helpers";
import { RollCountStrip } from "./RollCountStrip";
import { RollGrid } from "./RollGrid";
import { RollLockBar } from "./RollLockBar";

/** The marking surface for one open session. Unsaved marks live here; Save and Lock send them. */
export function RollBoard({ iid, call, floor, onChanged }: { iid: number; call: RollCall; floor: string; onChanged: () => void }) {
  const { can } = usePermission();
  const [draft, setDraft] = useState<Draft>({});
  const [error, setError] = useState("");
  useEffect(() => { setDraft({}); setError(""); }, [call.id, call.locked]);
  const readOnly = call.locked || !can("hostel.rollcall.mark");
  const pending = changes(call.entries, draft);

  const save = useMutation({
    mutationFn: () => hostelApi.markRollCall(iid, call.id, pending),
    onSuccess: () => { setDraft({}); setError(""); onChanged(); },
    onError: (cause) => setError(errorMessage(cause, "The marks could not be saved.")),
  });
  const lock = useMutation({
    mutationFn: async () => {
      if (pending.length) await hostelApi.markRollCall(iid, call.id, pending);
      return hostelApi.lockRollCall(iid, call.id);
    },
    onSuccess: (done) => {
      const absent = done.counts.absent ?? 0;
      toast.success(absent ? `Roll call locked. ${absent} absent without leave is on the dashboard.` : "Roll call locked");
      setDraft({}); setError(""); onChanged();
    },
    onError: (cause) => { setError(errorMessage(cause, "The roll call could not be locked.")); onChanged(); },
  });

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="campus-error">{error}</p>}
      {call.locked && <p role="status" className="rounded-lg border border-ink-900/15 bg-ink-900/5 px-3 py-2 text-sm">This session is locked and submitted. It can no longer be changed.</p>}
      {!call.locked && !can("hostel.rollcall.mark") && <p className="text-sm text-ink-500">You can view this roll call but not mark it.</p>}
      <RollCountStrip entries={call.entries} draft={draft} />
      <RollGrid entries={call.entries} floorFilter={floor} draft={draft} readOnly={readOnly} onMark={(id, mark) => setDraft((d) => ({ ...d, [id]: mark }))} onMarkAll={setDraft} />
      {!readOnly && <RollLockBar call={call} draft={draft} dirty={pending.length} saving={save.isPending} locking={lock.isPending} onSave={() => save.mutate()} onLock={() => lock.mutate()} />}
    </div>
  );
}
