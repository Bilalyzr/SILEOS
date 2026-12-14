import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelApplication } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { errorMessage, formatDate } from "@/components/institutions/CampusOsPrimitives";

const ROOM_LABEL = { any: "Any room", single: "Single room", shared: "Shared room" } as const;

/** A student with no bed: a day scholar. They can apply for one and follow the answer. */
export function ApplyForHostel({ iid, onAllocated }: { iid: number; onAllocated: () => void }) {
  const blocks = useQuery({ queryKey: ["hostel", "apply-blocks", iid], queryFn: () => hostelApi.applicationBlocks(iid) });
  const mine = useQuery({ queryKey: ["hostel", "my-applications", iid], queryFn: () => hostelApi.myApplications(iid) });
  const [blockId, setBlockId] = useState<number | "">("");
  const [roomType, setRoomType] = useState<HostelApplication["room_type"]>("any");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const waiting = (mine.data ?? []).find((a) => a.status === "pending");
  const approved = (mine.data ?? []).find((a) => a.status === "approved");
  const send = useMutation({
    mutationFn: () => hostelApi.apply(iid, { preferred_block_id: blockId === "" ? undefined : blockId, room_type: roomType, reason: reason.trim() }),
    onSuccess: () => { toast.success("Application sent"); setReason(""); setError(""); void mine.refetch(); },
    onError: (cause) => setError(errorMessage(cause, "The application could not be sent.")),
  });
  const withdraw = useMutation({
    mutationFn: (id: number) => hostelApi.withdrawApplication(iid, id),
    onSuccess: () => { toast.success("Application withdrawn"); void mine.refetch(); },
    onError: (cause) => toast.error(errorMessage(cause, "It could not be withdrawn.")),
  });
  return (
    <section className="space-y-4 rounded-xl border border-ink-900/10 bg-white p-5" aria-label="Apply for hostel">
      <div>
        <h2 className="text-base font-semibold text-ink-900">You are a day scholar</h2>
        <p className="mt-1 text-sm text-ink-700">You do not have a hostel bed yet. Apply below and the warden will review it.</p>
      </div>
      {approved && (
        <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          Your application was approved. <button type="button" className="font-semibold underline" onClick={onAllocated}>Open my hostel</button>
        </div>
      )}
      {waiting ? (
        <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
          <p className="font-medium text-amber-900">Your application is waiting for the warden.</p>
          <p className="text-ink-700">{waiting.preferred_block_name ?? "Any block"} · {ROOM_LABEL[waiting.room_type]} · sent {waiting.created_at ? formatDate(waiting.created_at) : ""}</p>
          <Button size="sm" variant="outline" disabled={withdraw.isPending} onClick={() => withdraw.mutate(waiting.id)}>Withdraw application</Button>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (reason.trim().length >= 3) send.mutate(); }}>
          {error && <p role="alert" className="campus-error">{error}</p>}
          <div className="campus-form-grid">
            <label className="campus-form">Preferred block
              <select className="campus-select" value={blockId} onChange={(e) => setBlockId(Number(e.target.value) || "")}>
                <option value="">No preference</option>
                {(blocks.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name} ({b.gender_type.toLowerCase()})</option>)}
              </select>
            </label>
            <label className="campus-form">Room type
              <select className="campus-select" value={roomType} onChange={(e) => setRoomType(e.target.value as HostelApplication["room_type"])}>
                {(Object.keys(ROOM_LABEL) as (keyof typeof ROOM_LABEL)[]).map((k) => <option key={k} value={k}>{ROOM_LABEL[k]}</option>)}
              </select>
            </label>
          </div>
          <label className="campus-form">Why do you need a hostel bed<textarea className="campus-select" rows={3} required minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <Button type="submit" disabled={reason.trim().length < 3 || send.isPending}>{send.isPending ? "Sending…" : "Apply for hostel"}</Button>
        </form>
      )}
      {(mine.data ?? []).filter((a) => a.status !== "pending").length > 0 && (
        <ul className="divide-y divide-ink-900/10 text-sm" aria-label="Earlier applications">
          {(mine.data ?? []).filter((a) => a.status !== "pending").map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{a.preferred_block_name ?? "Any block"} · {a.created_at ? formatDate(a.created_at) : ""}{a.decision_note ? ` · ${a.decision_note}` : ""}</span>
              <StatusBadge status={a.status === "withdrawn" ? "cancelled" : a.status} label={a.status === "withdrawn" ? "Withdrawn" : undefined} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
