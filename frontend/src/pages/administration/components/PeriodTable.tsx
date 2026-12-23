/** Years or terms with their state and lock control. */
import { Lock, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AcademicPeriod } from "@/types/governance";

export function PeriodTable({ title, rows, onToggle }: { title: string; rows: AcademicPeriod[]; onToggle: (p: AcademicPeriod) => void }) {
  return (
    <section className="overflow-x-auto rounded-xl border border-ink-900/10 bg-white p-3">
      <h3 className="mb-2 text-sm font-semibold text-ink-900">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-ink-500">None yet.</p> : (
        <table className="w-full text-sm">
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-t border-ink-900/5">
                <td className="py-2 font-medium">{p.name}</td>
                <td className="tabular-nums">{p.startDate} to {p.endDate}</td>
                <td>{p.locked ? "Locked" : p.active ? "Active" : p.completed ? "Completed" : "Open"}</td>
                <td className="text-right">
                  <Button type="button" variant="outline" disabled={!p.locked && !p.completed} title={!p.locked && !p.completed ? "Only a completed period can be locked" : undefined} onClick={() => onToggle(p)}>
                    {p.locked ? <><Unlock size={14} /> Unlock</> : <><Lock size={14} /> Lock</>}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
