import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelBlock, type Meal } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { MEALS, MEAL_LABEL } from "../mess-helpers";

/** Guest meals are logged against a block, so a warden's headcount (which covers its own blocks) includes them. */
export function GuestMealModal({ iid, blocks, open, onClose, onSaved }: { iid: number; blocks: readonly HostelBlock[]; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [meal, setMeal] = useState<Meal>("dinner");
  const [guests, setGuests] = useState(1);
  const [blockId, setBlockId] = useState<number | "">(blocks[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => hostelApi.logGuestMeal(iid, { meal, guests, block_id: Number(blockId), note: note.trim() }),
    onSuccess: () => { toast.success(`${guests} guest meal${guests === 1 ? "" : "s"} added`); setNote(""); setGuests(1); setError(""); onSaved(); },
    onError: (cause) => setError(errorMessage(cause, "The guest meals could not be added.")),
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Add guest meal">
      <form className="campus-form-grid" onSubmit={(e) => { e.preventDefault(); if (blockId) save.mutate(); }}>
        {error && <p role="alert" className="campus-error">{error}</p>}
        <label className="campus-form">Meal
          <select className="campus-select" value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>{MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}</select>
        </label>
        <label className="campus-form">Guests<input className="campus-select" type="number" min={1} max={500} value={guests} onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))} /></label>
        <label className="campus-form">Block
          <select className="campus-select" required value={blockId} onChange={(e) => setBlockId(Number(e.target.value) || "")}>
            <option value="">Choose a block</option>
            {blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label className="campus-form">Note<input className="campus-select" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Visiting parents of…" /></label>
        <p className="text-xs text-ink-500">Counted for today.</p>
        <div className="campus-form-actions flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!blockId || save.isPending}>{save.isPending ? "Adding…" : "Add guest meals"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
