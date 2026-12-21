import { useQuery } from "@tanstack/react-query";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import { Meter } from "../shared/kit";

export function QuotasTab({ institutionId }: { institutionId: number }) {
  const query = useQuery({ queryKey: ["desk-quotas", institutionId], queryFn: () => campusAdmin.seatQuotas(institutionId) });
  if (query.isError) return <CampusOsError message="Seat quotas could not be loaded." retry={() => void query.refetch()} />;
  if (query.isLoading) return <p className="text-sm text-ink-500">Loading…</p>;
  const rows = query.data ?? [];
  if (rows.length === 0) return <p className="text-sm text-ink-500">No programs yet. Add a program and an intake under Admissions → Settings.</p>;
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {rows.map((q) => {
        const left = Math.max(q.capacity - q.filled, 0);
        const tone = q.capacity > 0 && q.filled >= q.capacity ? "bad" : q.capacity > 0 && q.filled / q.capacity >= 0.85 ? "warn" : "ok";
        return (
          <article key={q.program_id} className="space-y-3 rounded-xl border border-ink-900/10 bg-white p-4" data-testid="quota-card">
            <header className="flex items-baseline justify-between gap-2">
              <h3 className="font-semibold text-ink-900">{q.program}</h3><span className="text-xs text-ink-500">{q.code}</span>
            </header>
            <p className="text-3xl font-semibold tabular-nums text-ink-900">{q.filled}<span className="text-lg text-ink-500"> / {q.capacity}</span></p>
            <Meter value={q.filled} max={q.capacity} tone={tone} />
            <p className="text-sm text-ink-600"><span className="tabular-nums">{left}</span> seat{left === 1 ? "" : "s"} left · <span className="tabular-nums">{q.enrolled}</span> enrolled · <span className="tabular-nums">{q.pending}</span> in progress</p>
          </article>
        );
      })}
    </div>
  );
}
