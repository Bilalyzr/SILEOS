/** Report periods offered next to an export button, and the dates they mean. */
export const REPORT_PERIODS = [7, 30, 90, 365] as const;

export const periodLabel = (days: number) => (days === 365 ? "Last year" : `Last ${days} days`);

/** YYYY-MM-DD in the browser's own calendar (not UTC, which can be a day off near midnight). */
export const localIso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const iso = localIso;

/** This month so far, or the whole of last month. */
export function monthRange(which: "this" | "last", now: Date = new Date()) {
  const first = new Date(now.getFullYear(), now.getMonth() - (which === "last" ? 1 : 0), 1);
  const last = which === "last" ? new Date(now.getFullYear(), now.getMonth(), 0) : now;
  return { start: iso(first), end: iso(last) };
}

/** The dates a dashboard period means, or null for the plain "last N days" periods. */
export function dashboardRange(period: string, from: string, to: string, now: Date = new Date()) {
  if (period === "this_month") return monthRange("this", now);
  if (period === "last_month") return monthRange("last", now);
  if (period === "custom" && /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to) return { start: from, end: to };
  return null;
}

/** The last `days` days up to and including today, as YYYY-MM-DD. */
export function rangeFromDays(days: number, now: Date = new Date()) {
  return { start: iso(new Date(now.getTime() - (days - 1) * 86400000)), end: iso(now) };
}
