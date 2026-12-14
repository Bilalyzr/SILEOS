import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelBlock, type HostelResident } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { BedPicker, type BedChoice } from "./BedPicker";
import { ResidentPicker } from "./ResidentPicker";

/** Tab 2: move a resident to another free bed. One server transaction: old bed freed, new bed taken, move logged. */
export function TransferPanel({ iid, blocks, residents, onDone }: { iid: number; blocks: readonly HostelBlock[]; residents: readonly HostelResident[]; onDone: () => void }) {
  const [memberId, setMemberId] = useState<number | null>(null);
  const [choice, setChoice] = useState<BedChoice | null>(null);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [pickerKey, setPickerKey] = useState(0);
  const resident = residents.find((r) => r.member_id === memberId) ?? null;

  const move = useMutation({
    mutationFn: () => hostelApi.transfer(iid, resident!.allocation_id, { bed_id: choice!.bedId, reason: reason.trim() }),
    onSuccess: (row) => {
      toast.success(`${row.student_name} moved to ${row.block_name} · ${row.room_number} · ${row.bed_code}`);
      setConfirming(false); setError(""); setMemberId(null); setChoice(null); setReason(""); setPickerKey((k) => k + 1);
      onDone();
    },
    onError: (cause) => { setConfirming(false); setError(errorMessage(cause, "The transfer could not be completed.")); },
  });

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="campus-error">{error}</p>}
      <ResidentPicker residents={residents} value={memberId} onChange={(id) => { setMemberId(id); setChoice(null); setPickerKey((k) => k + 1); }} />
      {resident && <p className="text-sm text-ink-600">Currently in {resident.block_name} · room {resident.room_number} · bed {resident.bed_code ?? "—"}</p>}
      {resident && <BedPicker key={pickerKey} blocks={blocks} gender={resident.gender} onChange={setChoice} />}
      <label className="campus-form">Reason<textarea className="campus-select" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why the move?" /></label>
      <div className="flex justify-end">
        <Button disabled={!resident || !choice || move.isPending} onClick={() => setConfirming(true)}>Transfer resident</Button>
      </div>
      <ConfirmModal
        open={confirming}
        title="Move this resident?"
        message={resident ? `${resident.name} leaves ${resident.block_name} · ${resident.room_number} and takes the chosen bed. Their old bed is freed and the move is logged.` : ""}
        confirmLabel="Move resident"
        pending={move.isPending}
        onConfirm={() => move.mutate()}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
