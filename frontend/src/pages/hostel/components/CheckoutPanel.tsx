import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelResident } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { ClearanceForm, draftFrom, type ClearanceDraft } from "./ClearanceForm";
import { ResidentPicker } from "./ResidentPicker";

/** Tab 3: complete the checklist, then vacate. "Finalize" is enabled only when the server says nothing blocks it. */
export function CheckoutPanel({ iid, residents, onDone }: { iid: number; residents: readonly HostelResident[]; onDone: () => void }) {
  const client = useQueryClient();
  const [memberId, setMemberId] = useState<number | null>(null);
  const [draft, setDraft] = useState<ClearanceDraft | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const resident = residents.find((r) => r.member_id === memberId) ?? null;
  const key = ["hostel", "clearance", iid, resident?.allocation_id] as const;
  const clearance = useQuery({ queryKey: key, queryFn: () => hostelApi.clearance(iid, resident!.allocation_id), enabled: !!resident });
  const server = clearance.data;

  useEffect(() => { if (server && !draft) setDraft(draftFrom(server)); }, [server, draft]);
  const dirty = !!server && !!draft && JSON.stringify(draft) !== JSON.stringify(draftFrom(server));

  const save = useMutation({
    mutationFn: () => hostelApi.saveClearance(iid, resident!.allocation_id, { ...draft!, damage_charges: draft!.damage_charges || "0" }),
    onSuccess: (next) => { client.setQueryData(key, next); setDraft(draftFrom(next)); setError(""); toast.success("Checklist saved"); },
    onError: (cause) => setError(errorMessage(cause, "The checklist could not be saved.")),
  });
  const vacate = useMutation({
    mutationFn: () => hostelApi.checkout(iid, resident!.allocation_id),
    onSuccess: (row) => { toast.success(`${row.student_name} has vacated; the bed is free`); setConfirming(false); setMemberId(null); setDraft(null); setError(""); onDone(); },
    onError: (cause) => { setConfirming(false); setError(errorMessage(cause, "The checkout was refused.")); },
  });

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="campus-error">{error}</p>}
      <ResidentPicker residents={residents} value={memberId} onChange={(id) => { setMemberId(id); setDraft(null); setError(""); }} />
      {resident && clearance.isLoading && <p className="text-sm text-ink-500">Checking Finance…</p>}
      {resident && server && draft && (
        <>
          <ClearanceForm draft={draft} onChange={setDraft} server={server} />
          {server.blockers.length > 0 && (
            <ul className="list-disc space-y-1 rounded-lg border border-amber-300 bg-amber-50 py-2 pl-7 pr-3 text-sm text-amber-900" aria-label="What still blocks checkout">
              {server.blockers.map((b) => <li key={b}>{b}</li>)}
            </ul>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save checklist"}</Button>
            <Button disabled={dirty || !server.ready || vacate.isPending} title={dirty ? "Save the checklist first" : undefined} onClick={() => setConfirming(true)}>Finalize checkout</Button>
          </div>
        </>
      )}
      <ConfirmModal open={confirming} danger title="Vacate this resident?" message={resident ? `${resident.name} leaves ${resident.block_name} · ${resident.room_number} and the bed is released.` : ""} confirmLabel="Vacate" pending={vacate.isPending} onConfirm={() => vacate.mutate()} onCancel={() => setConfirming(false)} />
    </div>
  );
}
