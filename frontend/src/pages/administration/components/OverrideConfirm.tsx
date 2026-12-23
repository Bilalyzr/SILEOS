/** Second step: re-read what will happen and type the phrase. */
import * as React from "react";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { FIELD } from "./ui";

interface Props { open: boolean; title: string; target: string; effect: string; reason: string; phrase: string; pending: boolean; onConfirm: () => void; onCancel: () => void }

export function OverrideConfirm({ open, title, target, effect, reason, phrase, pending, onConfirm, onCancel }: Props) {
  const [typed, setTyped] = React.useState("");
  React.useEffect(() => { if (!open) setTyped(""); }, [open]);
  return (
    <GlassDialog open={open} onOpenChange={(o) => (!o && !pending ? onCancel() : undefined)} title={`Confirm: ${title}`}>
      <div className="space-y-2 text-sm">
        <p className="font-semibold">{target}</p>
        <p>{effect}</p>
        <p className="text-ink-600">Reason: {reason}</p>
        <label className="block">Type {phrase} to confirm<input className={FIELD} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>Cancel</Button>
          <Button type="button" className="bg-red-600 hover:bg-red-700" disabled={pending || typed !== phrase} onClick={onConfirm}>Execute override</Button>
        </div>
      </div>
    </GlassDialog>
  );
}
