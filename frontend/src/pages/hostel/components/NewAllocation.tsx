import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelAllocation, type HostelBlock, type HostelCandidate, type MemberGender } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { BedPicker, type BedChoice } from "./BedPicker";

const HANDOVER = ["Key", "Mattress", "Locker", "Desk"];

/** Tab 1: place a student on a free bed. The server picks the check-in date (today) and locks the bed. */
export function NewAllocation({ iid, blocks, candidates, onDone }: { iid: number; blocks: readonly HostelBlock[]; candidates: readonly HostelCandidate[]; onDone: () => void }) {
  const [studentId, setStudentId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState<BedChoice | null>(null);
  const [gender, setGender] = useState<MemberGender | "">("");
  const [deposit, setDeposit] = useState("");
  const [items, setItems] = useState<string[]>(HANDOVER);
  const [error, setError] = useState("");
  const [placed, setPlaced] = useState<HostelAllocation | null>(null);
  const [formKey, setFormKey] = useState(0);

  const student = candidates.find((c) => c.member_id === studentId) ?? null;
  const block = blocks.find((b) => b.id === choice?.blockId) ?? null;
  const needsGender = !!block && (block.gender === "male" || block.gender === "female") && student?.gender !== "male" && student?.gender !== "female";
  const q = query.trim().toLowerCase();
  const shown = candidates.filter((c) => c.member_id === studentId || !q || c.name.toLowerCase().includes(q));

  const allocate = useMutation({
    mutationFn: () =>
      hostelApi.allocate(iid, choice!.roomId, studentId!, {
        bed_id: choice!.bedId,
        gender: needsGender && gender ? gender : undefined,
        security_deposit: deposit.trim() || undefined,
        handover_items: items,
      }),
    onSuccess: (row) => {
      toast.success(`Bed ${row.bed_code} is now locked to ${row.student_name}`);
      setPlaced(row);
      setError("");
      setStudentId(null); setChoice(null); setGender(""); setDeposit(""); setItems(HANDOVER); setQuery("");
      setFormKey((k) => k + 1);
      onDone();
    },
    onError: (cause) => setError(errorMessage(cause, "The bed could not be allocated.")),
  });
  const ready = !!studentId && !!choice && (!needsGender || !!gender);

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready) allocate.mutate(); }}>
      {error && <p role="alert" className="campus-error">{error}</p>}
      {placed && <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{placed.student_name} → {placed.block_name} · {placed.room_number} · bed {placed.bed_code}. The bed is locked.</p>}
      <div className="campus-form">
        <label>Student (not yet in a hostel)<input className="campus-select" type="search" placeholder="Search students…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <select className="campus-select" aria-label="Student" value={studentId ?? ""} onChange={(e) => { setStudentId(Number(e.target.value) || null); setChoice(null); setGender(""); }}>
          <option value="">{candidates.length ? "Choose a student" : "Every student already has a bed"}</option>
          {shown.map((c) => <option key={c.member_id} value={c.member_id}>{c.name}{c.gender ? ` (${c.gender})` : ""}</option>)}
        </select>
      </div>
      <BedPicker key={`${formKey}-${studentId ?? "none"}`} blocks={blocks} gender={student ? student.gender : null} onChange={setChoice} />
      {needsGender && (
        <label className="campus-form">
          This is a {block?.gender === "male" ? "boys" : "girls"} block and the student's gender is not on file. Record it
          <select className="campus-select" required value={gender} onChange={(e) => setGender(e.target.value as MemberGender | "")}>
            <option value="">Choose</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
          </select>
        </label>
      )}
      <div className="campus-form-grid">
        <label className="campus-form">Check-in date<input className="campus-select" value="Today (set by the server)" readOnly aria-readonly="true" /></label>
        <label className="campus-form">Security deposit (optional)<input className="campus-select" type="number" min={0} step="0.01" value={deposit} onChange={(e) => setDeposit(e.target.value)} /></label>
      </div>
      <fieldset className="campus-panel p-3">
        <legend className="px-1 text-sm font-medium">Handed over</legend>
        <div className="flex flex-wrap gap-4">
          {HANDOVER.map((item) => (
            <label key={item} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={items.includes(item)} onChange={(e) => setItems(e.target.checked ? [...items, item] : items.filter((x) => x !== item))} />
              {item}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex justify-end">
        <Button type="submit" disabled={!ready || allocate.isPending}>{allocate.isPending ? "Allocating…" : "Allocate bed"}</Button>
      </div>
    </form>
  );
}
