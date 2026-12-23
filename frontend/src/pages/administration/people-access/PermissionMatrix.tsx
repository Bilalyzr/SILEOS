/** Collapsible permission matrix for one role. */
import { Lock } from "lucide-react";
import { COLUMNS, keyOf, title, toggle, type GridGroup, type GridRow } from "./permissionGrid";

interface Props { groups: GridGroup[]; off: ReadonlySet<string>; locked: boolean; onChange: (off: Set<string>) => void }

export function PermissionMatrix({ groups, off, locked, onChange }: Props) {
  const cell = (row: GridRow, action: string) => {
    if (!row.actions.includes(action)) return <span className="text-ink-300">–</span>;
    const key = keyOf(row.page, action);
    if (locked) return <Lock size={14} aria-label={`${key} is protected`} className="inline text-ink-500" />;
    const on = !off.has(key);
    return (
      <button type="button" role="switch" aria-checked={on} aria-label={key} onClick={() => onChange(toggle(off, row, action, !on))}
        className={`relative inline-block h-5 w-9 rounded-full transition-colors ${on ? "bg-orange-500" : "bg-ink-900/20"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </button>
    );
  };

  return (
    <div className="space-y-2">
      {groups.map((group, index) => (
        <details key={group.module} open={index === 0} className="rounded-xl border border-ink-900/10 bg-white">
          <summary className="cursor-pointer px-4 py-2 text-sm font-semibold text-ink-900">{title(group.module)} <span className="font-normal text-ink-500">({group.rows.length})</span></summary>
          <div className="overflow-x-auto px-4 pb-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-ink-500">
                  <th className="py-1">Area</th>{COLUMNS.map((c) => <th key={c} className="px-2 text-center">{c}</th>)}<th className="px-2">Other actions</th>
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row) => (
                  <tr key={row.page} className="border-t border-ink-900/5">
                    <td className="py-1.5">{title(row.page.split(".")[1])}</td>
                    {COLUMNS.map((c) => <td key={c} className="px-2 text-center">{cell(row, c)}</td>)}
                    <td className="px-2">
                      <span className="flex flex-wrap gap-3">
                        {row.actions.filter((a) => !(COLUMNS as readonly string[]).includes(a)).map((a) => (
                          <span key={a} className="inline-flex items-center gap-1 text-xs">{a} {cell(row, a)}</span>
                        ))}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
    </div>
  );
}
