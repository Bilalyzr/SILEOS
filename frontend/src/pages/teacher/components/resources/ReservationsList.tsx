/** "My reservations" list with status, staff note and cancel for open ones. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { cancelReservation, keys } from "./resources-api";
import { RESERVATION_LABELS, formatDay, isOpenReservation } from "./resources-helpers";
import type { Reservation } from "./resources-types";

const tone = (s: Reservation["status"]) => (s === "READY" ? "approved" : s.toLowerCase());

export function ReservationsList({ iid, reservations }: { iid: number; reservations: readonly Reservation[] }) {
  const client = useQueryClient();
  const [target, setTarget] = useState<Reservation | null>(null);
  const cancel = useMutation({
    mutationFn: (r: Reservation) => cancelReservation(iid, r.id),
    onSuccess: () => { setTarget(null); void client.invalidateQueries({ queryKey: keys.library(iid) }); },
  });
  return (
    <section className="space-y-2" aria-label="My reservations">
      <h2 className="text-base font-semibold text-ink-900">My reservations</h2>
      {!reservations.length ? <p className="text-sm text-ink-600">No reservations yet.</p> : null}
      <ul className="divide-y divide-ink-900/10 rounded-xl border border-ink-900/10 bg-white">
        {reservations.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink-900">{r.book_title}{r.author ? <span className="font-normal text-ink-600"> · {r.author}</span> : null}</p>
              <p className="text-xs text-ink-500"><span className="tabular-nums">Requested {formatDay(r.created_at)}</span>{r.staff_note ? ` · Library: ${r.staff_note}` : ""}</p>
            </div>
            <StatusBadge status={tone(r.status)} label={RESERVATION_LABELS[r.status]} />
            {isOpenReservation(r.status) ? <Button type="button" size="sm" variant="ghost" aria-label={`Cancel reservation of ${r.book_title}`} onClick={() => setTarget(r)}>Cancel</Button> : null}
          </li>
        ))}
      </ul>
      <ConfirmModal open={target !== null} danger title="Cancel this reservation?" confirmLabel="Cancel reservation" pending={cancel.isPending}
        message={<>{target?.book_title} will no longer be held for you. {cancel.isError ? errorMessage(cancel.error, "") : ""}</>}
        onCancel={() => setTarget(null)} onConfirm={() => target && cancel.mutate(target)} />
    </section>
  );
}
