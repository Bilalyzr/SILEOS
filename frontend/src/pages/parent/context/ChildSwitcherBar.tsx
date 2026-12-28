/** Header bar: who is on screen, and the switcher when there is more than one child. */
import { childKey, useParentChild } from "./ParentChildContext";

export function ChildSwitcherBar() {
  const { children, child, select } = useParentChild();
  if (!child) return null;
  const initials = child.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const study = [child.program, child.batches.join(", ")].filter(Boolean).join(" · ");
  return (
    <section aria-label="Selected child" className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-orange-100 text-sm font-bold text-[#EA580C]">{initials}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-[#0F172A]">{child.name}</p>
        <p className="truncate text-xs text-slate-500">
          Roll No {child.roll_no || "not assigned"} · {study || "No batch yet"} · {child.institution_name}
        </p>
      </div>
      {children.length > 1 && (
        <label className="text-sm text-slate-600">
          <span className="sr-only">Choose a child</span>
          <select value={childKey(child)} onChange={(e) => select(e.target.value)} className="rounded-full border border-slate-200 bg-white px-3 py-2">
            {children.map((c) => (
              <option key={childKey(c)} value={childKey(c)}>{c.name}{c.suspended ? " (campus suspended)" : ""}</option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}
