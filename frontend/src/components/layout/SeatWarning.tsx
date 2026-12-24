/** Tells the campus admin when student or staff seats are nearly used up. */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { governanceApi } from "@/api/governance";

export function SeatWarning() {
  const seats = useQuery({ queryKey: ["gov", "seats"], queryFn: () => governanceApi.seats(), staleTime: 60_000, retry: false });
  const close = Object.entries(seats.data ?? {}).filter(([, s]) => s.warning);
  if (!close.length) return null;
  const full = close.some(([, s]) => (s.pct ?? 0) >= 100);
  return (
    <p role="alert" className="mx-4 rounded-lg border border-amber-500 bg-amber-50 px-4 py-2 text-sm">
      {full ? "Seat limit reached — contact SILEOS to upgrade. " : "Seats are nearly used up. "}
      {close.map(([kind, s]) => `${s.used} of ${s.limit} ${kind}`).join(", ")}.{" "}
      <Link className="font-medium underline" to="/administration/plan-usage">Plan &amp; Usage</Link>
    </p>
  );
}
