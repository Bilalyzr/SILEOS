/** The wizard's inputs: rounded, orange focus ring, inline error. */
import * as React from "react";

export const INPUT = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#EA580C] focus:outline-none focus:ring-2 focus:ring-[#EA580C]/30";

export function Field({ label, error, hint, children, className = "" }: {
  label: string; error?: string; hint?: React.ReactNode; children: React.ReactElement; className?: string;
}) {
  const id = React.useId();
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-[#0F172A]">{label}</label>
      {React.cloneElement(children, { id, className: `${INPUT} ${children.props.className ?? ""}`, "aria-invalid": error ? true : undefined })}
      {error ? <p role="alert" className="mt-1 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function Check({ label, checked, onChange, disabled, hint }: {
  label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean; hint?: string;
}) {
  return (
    <label className={`flex items-start gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <input type="checkbox" className="mt-0.5 accent-[#EA580C]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="font-medium text-[#0F172A]">{label}</span>{hint ? <span className="block text-xs text-slate-500">{hint}</span> : null}</span>
    </label>
  );
}

export const Heading = ({ children }: { children: React.ReactNode }) => <h3 className="text-sm font-semibold text-[#0F172A]">{children}</h3>;
