/** Tab 1 — Lab & Room Bookings: type filter, day availability, Book Slot, my bookings. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BookingModal } from "./BookingModal";
import { MyBookings } from "./MyBookings";
import { fetchBookings, fetchRooms, keys } from "./resources-api";
import { formatRange, todayIso } from "./resources-helpers";
import { ROOM_KIND_LABELS, type RoomKind } from "./resources-types";

const FILTERS: { value: RoomKind | ""; label: string }[] = [
  { value: "", label: "All" }, { value: "LAB", label: ROOM_KIND_LABELS.LAB },
  { value: "SMART_CLASSROOM", label: ROOM_KIND_LABELS.SMART_CLASSROOM }, { value: "SEMINAR_HALL", label: ROOM_KIND_LABELS.SEMINAR_HALL },
];

export function BookingsTab({ iid }: { iid: number }) {
  const [kind, setKind] = useState<RoomKind | "">("");
  const [day, setDay] = useState(todayIso());
  const [modal, setModal] = useState<{ roomId: number | null } | null>(null);
  const rooms = useQuery({ queryKey: keys.rooms(iid, kind, day), queryFn: () => fetchRooms(iid, kind, day) });
  const allRooms = useQuery({ queryKey: keys.rooms(iid, "", day), queryFn: () => fetchRooms(iid, "", day) });
  const bookings = useQuery({ queryKey: keys.bookings(iid), queryFn: () => fetchBookings(iid) });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Room type">
          {FILTERS.map((f) => (
            <button key={f.value} type="button" aria-pressed={kind === f.value} onClick={() => setKind(f.value)}
              className={`rounded-pill px-3 py-1 text-sm font-medium transition ${kind === f.value ? "bg-copper-500 text-white" : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"}`}>{f.label}</button>
          ))}
        </div>
        <label className="ml-auto text-sm font-medium text-ink-800">Availability on <Input type="date" className="ml-2 inline-block w-40" value={day} onChange={(e) => setDay(e.target.value || todayIso())} /></label>
        <Button type="button" onClick={() => setModal({ roomId: null })} disabled={!allRooms.data?.length}>Book Slot</Button>
      </div>
      {rooms.isLoading ? <CampusOsLoading label="Loading rooms" /> : null}
      {rooms.isError ? <CampusOsError message={errorMessage(rooms.error, "Rooms could not be loaded.")} retry={() => void rooms.refetch()} /> : null}
      {rooms.data && !rooms.data.length ? <p className="text-sm text-ink-600">No rooms of this type are set up yet.</p> : null}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {(rooms.data ?? []).map((r) => (
          <li key={r.id} className="rounded-xl border border-ink-900/10 bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-semibold text-ink-900">{r.name}</p><p className="text-xs text-ink-500">{ROOM_KIND_LABELS[r.kind]} · seats <span className="tabular-nums">{r.capacity}</span></p></div>
              {r.needs_approval ? <span className="rounded-pill bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Needs approval</span> : null}
            </div>
            <p className="mt-3 text-xs font-medium text-ink-700">Booked this day</p>
            {r.booked.length ? (
              <ul className="mt-1 space-y-0.5 text-sm tabular-nums text-ink-800">{r.booked.map((b, i) => <li key={i}>{formatRange(b)} <span className="text-xs capitalize text-ink-500">({b.status})</span></li>)}</ul>
            ) : <p className="mt-1 text-sm text-emerald-700">Free all day</p>}
            <Button type="button" size="sm" variant="outline" className="mt-3" aria-label={`Book ${r.name}`} onClick={() => setModal({ roomId: r.id })}>Book Slot</Button>
          </li>
        ))}
      </ul>
      {bookings.isError ? <CampusOsError message={errorMessage(bookings.error, "Your bookings could not be loaded.")} retry={() => void bookings.refetch()} /> : <MyBookings iid={iid} bookings={bookings.data ?? []} />}
      <BookingModal iid={iid} open={modal !== null} rooms={allRooms.data ?? []} roomId={modal?.roomId ?? null} day={day} onClose={() => setModal(null)} />
    </div>
  );
}
