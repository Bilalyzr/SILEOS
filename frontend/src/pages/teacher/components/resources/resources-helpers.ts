/** Teacher Resources — date/time helpers and booking-window validation. */
import type { BookedRange, BookingStatus, ReservationStatus } from "./resources-types";

export const todayIso = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const pad = (n: number) => String(n).padStart(2, "0");
export const hhmm = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const formatRange = (r: Pick<BookedRange, "starts_at" | "ends_at">) => `${hhmm(r.starts_at)}–${hhmm(r.ends_at)}`;
export const formatDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
export const formatWhen = (b: { starts_at: string; ends_at: string }) => `${formatDay(b.starts_at)}, ${formatRange(b)}`;

export const BOOKING_LABELS: Record<BookingStatus, string> = { pending: "Pending", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled" };
export const isCancellable = (s: BookingStatus) => s === "pending" || s === "approved";
export const RESERVATION_LABELS: Record<ReservationStatus, string> = { PENDING: "Pending", READY: "Ready to collect", FULFILLED: "Fulfilled", REJECTED: "Rejected", CANCELLED: "Cancelled" };
export const isOpenReservation = (s: ReservationStatus) => s === "PENDING" || s === "READY";

export interface Window { startsAt: string; endsAt: string }
/** Builds ISO UTC bounds from a local date and HH:MM times; returns an error string when unusable. */
export function buildWindow(date: string, start: string, end: string, now: Date = new Date()): { window: Window | null; error: string } {
  if (!date || !start || !end) return { window: null, error: "" };
  const s = new Date(`${date}T${start}`);
  const e = new Date(`${date}T${end}`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return { window: null, error: "Enter a valid date and time." };
  if (e <= s) return { window: null, error: "End time must be after the start time." };
  if (e.getTime() - s.getTime() > 8 * 3600_000) return { window: null, error: "A booking can be at most 8 hours." };
  if (s < now) return { window: null, error: "Start time is in the past." };
  return { window: { startsAt: s.toISOString(), endsAt: e.toISOString() }, error: "" };
}
