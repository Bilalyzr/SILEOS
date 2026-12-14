import type { HostelPass } from "@/api/campus-hostel";
import { passSteps } from "./student-helpers";

const DOT = { done: "bg-emerald-600 text-white", current: "bg-amber-500 text-white", todo: "bg-ink-900/10 text-ink-500", stopped: "bg-rose-600 text-white" } as const;

/** Requested, Approved, Out, Back: where this pass is right now. */
export function PassTracker({ pass }: { pass: HostelPass }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs" aria-label="Approval progress">
      {passSteps(pass).map((s, i) => (
        <li key={s.label} className="flex items-center gap-1.5" aria-current={s.state === "current" ? "step" : undefined}>
          <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${DOT[s.state]}`}>{i + 1}</span>
          <span className={s.state === "todo" ? "text-ink-500" : "font-medium text-ink-900"}>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}
