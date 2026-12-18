/** Pure attendance maths for the daily register. Present and late count as attended; excused days are left out of the total. */
import type { DayRecord } from "./campus-api";

export const TARGET_PCT = 75;

export interface AttendanceTotals {
  present: number;
  late: number;
  absent: number;
  excused: number;
  attended: number;
  total: number;
  pct: number | null;
}

export function summarize(records: readonly DayRecord[]): AttendanceTotals {
  const count = (s: string) => records.filter((r) => r.status === s).length;
  const present = count("present");
  const late = count("late");
  const absent = count("absent");
  const excused = count("excused");
  const attended = present + late;
  const total = attended + absent;
  return { present, late, absent, excused, attended, total, pct: total > 0 ? (attended / total) * 100 : null };
}

/**
 * Consecutive classes to attend to reach 75%: ceil((0.75*total - attended) / 0.25),
 * written in integers as 3*total - 4*attended so float rounding can never add a class.
 */
export function classesNeeded(attended: number, total: number): number {
  if (total <= 0 || attended * 4 >= total * 3) return 0;
  return 3 * total - 4 * attended;
}

/** How many more classes can be missed while staying at or above 75%: floor((4*attended - 3*total) / 3). */
export function classesCanSkip(attended: number, total: number): number {
  if (total <= 0 || attended * 4 < total * 3) return 0;
  return Math.floor((4 * attended - 3 * total) / 3);
}
