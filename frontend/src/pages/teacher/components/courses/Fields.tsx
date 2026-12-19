/** Small labelled form controls shared by the courses modals. */
import type { ReactNode, SelectHTMLAttributes } from "react";

export const controlClass =
  "h-10 w-full rounded-lg border border-ink-900/15 bg-white px-3 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-copper-500 disabled:opacity-50";

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="text-sm">
      <label className="block font-medium text-ink-800">
        {label}
        <span className="mt-1 block font-normal">{children}</span>
      </label>
      {hint && !error ? <p className="mt-1 text-xs text-ink-500">{hint}</p> : null}
      {error ? <p role="alert" className="mt-1 text-xs text-rose-600">{error}</p> : null}
    </div>
  );
}

export interface Option { value: string | number; label: string }

export function SelectBox({ options, placeholder, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { options: readonly Option[]; placeholder?: string }) {
  return (
    <select {...rest} className={`${controlClass} ${rest.className ?? ""}`}>
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function ProgressBar({ pct, label }: { pct: number; label: string }) {
  const value = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="space-y-1">
      <div className="h-2 overflow-hidden rounded-full bg-ink-900/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label={label}>
        <div className="h-full rounded-full bg-copper-500 transition-all" style={{ width: `${value}%` }} />
      </div>
      <p className="text-xs font-medium tabular-nums text-ink-700">{label}</p>
    </div>
  );
}
