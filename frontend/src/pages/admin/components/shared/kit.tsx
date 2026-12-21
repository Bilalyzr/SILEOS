/** Small form and display pieces shared by the Phase A2 admin desks. */
import * as React from "react";
import toast from "react-hot-toast";

export function errorText(error: unknown, fallback = "Something went wrong."): string {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  return error instanceof Error && error.message ? error.message : fallback;
}

export const notify = { ok: (m: string) => toast.success(m), fail: (e: unknown) => toast.error(errorText(e)) };

export const inr = (n: number, currency = "INR") =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number.isFinite(n) ? n : 0);

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium text-ink-800">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-ink-500">{hint}</span> : null}
    </label>
  );
}

const CONTROL = "h-10 w-full rounded-md border border-ink-900/15 bg-white px-3 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-copper-500";
export const controlClass = CONTROL;

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${CONTROL} ${props.className ?? ""}`} />;
}

export interface Option { value: string; label: string }

export function NativeSelect({ value, onChange, options, placeholder, disabled }: {
  value: string; onChange: (v: string) => void; options: readonly Option[]; placeholder?: string; disabled?: boolean;
}) {
  return (
    <select className={CONTROL} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** Filter pills with a count each (counts use tabular-nums so they do not jitter). */
export function Pills<K extends string>({ value, onChange, items }: {
  value: K; onChange: (k: K) => void; items: readonly { key: K; label: string; count: number }[];
}) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter">
      {items.map((i) => (
        <button
          key={i.key} type="button" role="tab" aria-selected={value === i.key} onClick={() => onChange(i.key)}
          className={`rounded-full border px-3 py-1 text-sm transition-colors ${value === i.key ? "border-copper-500 bg-copper-500 text-white" : "border-ink-900/15 bg-white text-ink-700 hover:bg-limestone-100"}`}
        >
          {i.label} <span className="ml-1 tabular-nums opacity-80">{i.count}</span>
        </button>
      ))}
    </div>
  );
}

export function Meter({ value, max, tone }: { value: number; max: number; tone?: "ok" | "warn" | "bad" }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const colour = tone === "bad" ? "bg-red-500" : tone === "warn" ? "bg-amber-500" : "bg-copper-500";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-limestone-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full ${colour}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink-900">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export const DAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
