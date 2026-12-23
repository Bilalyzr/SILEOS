/** Start a new academic year: details, then type its name to confirm. */
import * as React from "react";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import type { RolloverInput } from "@/types/governance";
import { errorText } from "../people-access/shared";

const EMPTY: RolloverInput = { label: "", startDate: "", endDate: "", confirm: "", lockPrevious: false };
const FIELD = "w-full rounded-lg border border-ink-900/10 px-3 py-2 text-sm";

export function RolloverWizard({ open, institutionId, onClose, onDone }: { open: boolean; institutionId: number; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = React.useState<RolloverInput>(EMPTY);
  const [step, setStep] = React.useState<1 | 2>(1);
  const [error, setError] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const set = (patch: Partial<RolloverInput>) => setForm((f) => ({ ...f, ...patch }));
  const close = () => { setForm(EMPTY); setStep(1); setError(""); onClose(); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (step === 1) return setStep(2);
    setPending(true);
    setError("");
    try {
      await governanceApi.rollover(form, institutionId);
      toast.success(`${form.label} is now the active year`);
      onDone();
      close();
    } catch (e) {
      setError(errorText(e, "The new year could not be created."));
    } finally {
      setPending(false);
    }
  };

  return (
    <GlassDialog open={open} onOpenChange={(o) => (o || pending ? undefined : close())} title="Start a new academic year">
      <form onSubmit={(e) => void submit(e)} className="space-y-3 text-sm">
        {step === 1 ? (
          <>
            <input aria-label="Year name" placeholder="Year name, e.g. 2027-28" required minLength={4} className={FIELD} value={form.label} onChange={(e) => set({ label: e.target.value })} />
            <label className="block">Starts<input type="date" required className={FIELD} value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} /></label>
            <label className="block">Ends<input type="date" required min={form.startDate} className={FIELD} value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} /></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.lockPrevious} onChange={(e) => set({ lockPrevious: e.target.checked })} />Lock the current year (only if it has ended)</label>
          </>
        ) : (
          <>
            <p><strong>{form.label}</strong> ({form.startDate} to {form.endDate}) becomes the active year. No students, courses or fees are moved or deleted.</p>
            <input aria-label="Type the year name to confirm" placeholder={`Type ${form.label} to confirm`} required className={FIELD} value={form.confirm} onChange={(e) => set({ confirm: e.target.value })} />
          </>
        )}
        {error ? <p role="alert" className="text-red-600">{error}</p> : null}
        <div className="flex gap-2">
          {step === 2 ? <Button type="button" variant="outline" onClick={() => setStep(1)}>Back</Button> : null}
          <Button type="submit" disabled={pending || (step === 2 && form.confirm !== form.label)}>{step === 1 ? "Continue" : "Create year"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
