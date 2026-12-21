import type { MasterSlot } from "@/types/campus-admin";

export const GRID_DAYS = [
  { n: 1, label: "Mon" }, { n: 2, label: "Tue" }, { n: 3, label: "Wed" }, { n: 4, label: "Thu" }, { n: 5, label: "Fri" }, { n: 6, label: "Sat" },
] as const;
export const MAX_PERIODS = 8;

export interface Period { no: number; start: string; end: string }

const pad = (n: number) => String(n).padStart(2, "0");
/** Default hour-long periods from 09:00, used where no slot has fixed a period's time yet. */
export const defaultPeriod = (no: number): Period => ({ no, start: `${pad(8 + no)}:00`, end: `${pad(9 + no)}:00` });

/** Every period 1..MAX, taking the time from an existing slot when one defines it. */
export function periodsFor(slots: readonly MasterSlot[]): Period[] {
  const known = new Map<number, Period>();
  for (const s of slots) if (!known.has(s.period_no)) known.set(s.period_no, { no: s.period_no, start: s.start_time, end: s.end_time });
  return Array.from({ length: MAX_PERIODS }, (_, i) => known.get(i + 1) ?? defaultPeriod(i + 1));
}

export const cellSlots = (slots: readonly MasterSlot[], day: number, period: number) => slots.filter((s) => s.day_of_week === day && s.period_no === period);
