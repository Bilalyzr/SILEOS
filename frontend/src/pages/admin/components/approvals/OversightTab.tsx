import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusOps } from "@/api/campus-admin-ops";
import type { OversightCard } from "@/types/campus-ops";

const TONE = { neutral: "text-ink-900", good: "text-emerald-700", warn: "text-amber-700", bad: "text-red-700" } as const;

function Card({ card }: { card: OversightCard }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-ink-900/10 bg-white p-4" aria-label={`${card.title} health`} data-testid={`oversight-${card.key}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-ink-900">{card.title}</h3>
        <span className={`rounded-full px-2 py-0.5 text-xs ${card.healthy ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{card.healthy ? "Healthy" : "Needs attention"}</span>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {card.stats.map((s) => <div key={s.label}><dd className={`text-xl font-semibold tabular-nums ${TONE[s.tone]}`}>{s.value}</dd><dt className="text-xs text-ink-500">{s.label}</dt></div>)}
      </dl>
      <ul className="min-h-[2.5rem] space-y-1 text-sm text-ink-700">
        {card.alerts.length ? card.alerts.map((a) => <li key={a}>⚠ {a}</li>) : <li className="text-ink-500">Nothing needs attention.</li>}
      </ul>
      <Link to={card.href} className="mt-auto text-sm font-medium text-copper-600 hover:underline">Open Workspace →</Link>
    </section>
  );
}

/** Compact live health cards for the three departments the admin oversees. */
export function OversightTab({ institutionId }: { institutionId: number }) {
  const query = useQuery({ queryKey: ["desk-oversight", institutionId], queryFn: () => campusOps.oversight(institutionId), refetchInterval: 60_000 });
  if (query.isError) return <CampusOsError message="Department health could not be loaded." retry={() => void query.refetch()} />;
  if (!query.data) return <p className="text-sm text-ink-500">Loading…</p>;
  return <div className="grid gap-4 md:grid-cols-3">{query.data.cards.map((c) => <Card key={c.key} card={c} />)}</div>;
}
