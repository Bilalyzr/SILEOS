/** Pure helpers for the mess screens. */
import type { DietType, Meal, MessHeadcount, MessMenuDay } from "@/api/campus-hostel";

export const MEALS: readonly Meal[] = ["breakfast", "lunch", "snacks", "dinner"];
export const MEAL_LABEL: Record<Meal, string> = { breakfast: "Breakfast", lunch: "Lunch", snacks: "Snacks", dinner: "Dinner" };
export const DIETS: readonly DietType[] = ["veg", "non_veg", "special"];
export const DIET_LABEL: Record<DietType, string> = { veg: "Veg", non_veg: "Non-veg", special: "Special" };
export const DAY_LABEL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * One meal's arithmetic, in the order the kitchen reads it. Every number comes from the server:
 * active residents, minus those with no meal plan, minus those out on a gate pass, equals the residents who
 * eat; plus guest meals gives the plates to cook.
 */
export function formula(hc: MessHeadcount, meal: Meal) {
  const m = hc.meals[meal];
  return { active: hc.residents, noPlan: hc.no_plan, away: hc.away, eating: m.residents, guests: m.guests, net: m.total, diets: { veg: m.veg, non_veg: m.non_veg, special: m.special } };
}

/** Dietary and allergy tags: the plan note, split on commas. The note is the only place they are stored. */
export const tagsFromNote = (note: string): string[] => note.split(",").map((t) => t.trim()).filter(Boolean);

export const fullWeek = (days: readonly MessMenuDay[]): MessMenuDay[] =>
  DAY_LABEL.map((_, d) => days.find((x) => x.day_of_week === d) ?? { day_of_week: d, breakfast: "", lunch: "", snacks: "", dinner: "" });

/** Days from first to last inclusive. */
export const rebateDays = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

export const average = (ratings: readonly number[]): number | null => (ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null);
