/** Where you are. Finished steps can be revisited. */
import { STEPS } from "./types";

export function WizardStepper({ step, onJump }: { step: number; onJump: (step: number) => void }) {
  return (
    <ol aria-label="Progress" className="sticky -top-4 z-10 -mx-5 -mt-4 mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-5 py-3">
      {STEPS.map((label, i) => (
        <li key={label} className="flex-1">
          <button type="button" disabled={i >= step} aria-current={i === step ? "step" : undefined} onClick={() => onJump(i)}
            className={`w-full whitespace-nowrap border-b-2 pb-1 text-left text-xs font-semibold ${i <= step ? "border-[#EA580C] text-[#0F172A]" : "border-slate-200 text-slate-400"}`}>
            {i + 1}. {label}
          </button>
        </li>
      ))}
    </ol>
  );
}
