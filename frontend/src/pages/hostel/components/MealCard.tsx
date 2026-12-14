import type { Meal, MessHeadcount } from "@/api/campus-hostel";
import { DIETS, DIET_LABEL, MEAL_LABEL, formula } from "../mess-helpers";

const Row = ({ label, value, sign, strong }: { label: string; value: number; sign?: string; strong?: boolean }) => (
  <div className={`flex items-baseline justify-between ${strong ? "border-t border-ink-900/20 pt-1 font-semibold" : "text-ink-700"}`}>
    <dt className="text-sm">{sign && <span className="mr-1 inline-block w-3 text-ink-500">{sign}</span>}{label}</dt>
    <dd className="text-sm tabular-nums">{value}</dd>
  </div>
);

/** One meal: the kitchen arithmetic top to bottom, then the diet split of the residents who eat. */
export function MealCard({ meal, headcount }: { meal: Meal; headcount: MessHeadcount }) {
  const f = formula(headcount, meal);
  return (
    <section aria-label={MEAL_LABEL[meal]} className="space-y-3 rounded-lg border border-ink-900/10 bg-white p-3">
      <header className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">{MEAL_LABEL[meal]}</h3>
        <p className="text-xs text-ink-500">plates to cook</p>
      </header>
      <p className="text-3xl font-semibold tabular-nums" aria-label={`${f.net} plates for ${MEAL_LABEL[meal]}`}>{f.net}</p>
      <dl className="space-y-1">
        <Row label="Active residents" value={f.active} />
        <Row label="No meal plan" value={f.noPlan} sign="−" />
        <Row label="Out on a gate pass" value={f.away} sign="−" />
        <Row label="Residents eating" value={f.eating} sign="=" strong />
        <Row label="Guest meals" value={f.guests} sign="+" />
        <Row label="Net plates to cook" value={f.net} sign="=" strong />
      </dl>
      <div>
        <p className="mb-1 text-xs uppercase tracking-wide text-ink-500">Residents eating, by diet</p>
        <ul className="flex flex-wrap gap-2">
          {DIETS.map((d) => <li key={d} className="rounded-full border border-ink-900/15 px-2 py-0.5 text-xs">{DIET_LABEL[d]} <span className="font-semibold tabular-nums">{f.diets[d]}</span></li>)}
        </ul>
        <p className="mt-1 text-xs text-ink-500">Guest meals have no diet recorded.</p>
      </div>
    </section>
  );
}
