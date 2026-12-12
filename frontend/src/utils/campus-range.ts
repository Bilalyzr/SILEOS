/** Report periods offered next to an export button, and the dates they mean. */
export const REPORT_PERIODS = [7, 30, 90, 365] as const;

export const periodLabel = (days: number) => (days === 365 ? "Last year" : `Last ${days} days`);

const iso = (date: Date) => date.toISOString().slice(0, 10);

/** The last `days` days up to and including today, as YYYY-MM-DD. */
export function rangeFromDays(days: number, now: Date = new Date()) {
  return { start: iso(new Date(now.getTime() - (days - 1) * 86400000)), end: iso(now) };
}
