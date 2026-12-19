/** "My bookings" table with status badges and cancel-with-confirmation. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { cancelBooking, keys } from "./resources-api";
import { BOOKING_LABELS, formatWhen, isCancellable } from "./resources-helpers";
import { ROOM_KIND_LABELS, type RoomBooking } from "./resources-types";

export function MyBookings({ iid, bookings }: { iid: number; bookings: readonly RoomBooking[] }) {
  const client = useQueryClient();
  const [target, setTarget] = useState<RoomBooking | null>(null);
  const cancel = useMutation({
    mutationFn: (b: RoomBooking) => cancelBooking(iid, b.id),
    onSuccess: () => { setTarget(null); void client.invalidateQueries({ queryKey: keys.bookings(iid) }); void client.invalidateQueries({ queryKey: keys.roomsAll(iid) }); },
  });
  const columns: DataTableColumn<RoomBooking>[] = [
    { key: "room_name", header: "Room", render: (b) => <span><span className="font-medium text-ink-900">{b.room_name}</span> <span className="text-xs text-ink-500">{ROOM_KIND_LABELS[b.room_kind]}</span></span> },
    { key: "starts_at", header: "When", render: (b) => <span className="tabular-nums">{formatWhen(b)}</span> },
    { key: "purpose", header: "Purpose" },
    { key: "status", header: "Status", className: "w-28", render: (b) => <StatusBadge status={b.status} label={BOOKING_LABELS[b.status]} /> },
    { key: "decision_note", header: "Note", render: (b) => b.decision_note || "—" },
    { key: "id", header: "", className: "w-24 text-right", render: (b) => (isCancellable(b.status)
      ? <Button type="button" size="sm" variant="ghost" aria-label={`Cancel booking of ${b.room_name}`} onClick={() => setTarget(b)}>Cancel</Button> : null) },
  ];
  return (
    <section className="space-y-2" aria-label="My bookings">
      <h2 className="text-base font-semibold text-ink-900">My bookings</h2>
      <DataTable<RoomBooking> rows={bookings} rowKey={(b) => b.id} columns={columns} searchKeys={["room_name", "purpose"]} searchPlaceholder="Search bookings…"
        emptyTitle="No bookings yet" emptyDescription="Book a lab, smart classroom or seminar hall above." />
      <ConfirmModal open={target !== null} danger title="Cancel this booking?" confirmLabel="Cancel booking" pending={cancel.isPending}
        message={<>{target?.room_name} on {target ? formatWhen(target) : ""} will be released. {cancel.isError ? errorMessage(cancel.error, "") : ""}</>}
        onCancel={() => setTarget(null)} onConfirm={() => target && cancel.mutate(target)} />
    </section>
  );
}
