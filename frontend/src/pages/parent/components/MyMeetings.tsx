/** Scheduled and past meetings for this child, with cancel and the teacher's summary. */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import type { ParentChild, PtmSlot } from "@/types/parent";
import { day, Loaded } from "./parts";

const upcoming = (s: PtmSlot) => s.status === "BOOKED" && new Date(`${s.date}T${s.start_time}`).getTime() > Date.now();

export function MyMeetings({ child }: { child: ParentChild }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["parent-ptm-bookings"], queryFn: parentService.ptmBookings });
  const [dropping, setDropping] = useState<PtmSlot | null>(null);
  const cancel = useMutation({
    mutationFn: (id: number) => parentService.cancelPtm(id),
    onSettled: () => {
      setDropping(null);
      void client.invalidateQueries({ queryKey: ["parent-ptm-bookings"] });
      void client.invalidateQueries({ queryKey: ["parent-child"] });
    },
  });
  return (
    <section aria-label="My Scheduled & Past PTMs" className="space-y-2">
      <h3 className="text-sm font-semibold text-[#0F172A]">My Scheduled &amp; Past PTMs</h3>
      {cancel.isError && <p role="alert" className="text-sm text-red-600">{errorMessage(cancel.error, "Could not cancel the meeting.")}</p>}
      <Loaded query={query}>
        {(rows) => (
          <DataTable
            rows={rows.filter((r) => r.student_id === child.student_id)}
            rowKey={(r) => r.id}
            searchKeys={["teacher_name"]}
            emptyTitle="No meetings yet"
            columns={[
              { key: "date", header: "When", className: "tabular-nums", render: (r) => `${day(r.date)} · ${r.start_time}–${r.end_time}` },
              { key: "teacher_name", header: "Teacher" },
              { key: "room_or_link", header: "Where", render: (r) => (r.room_or_link?.startsWith("https://") ? <a className="underline" href={r.room_or_link} target="_blank" rel="noreferrer">Join online</a> : r.room_or_link || "Room to be told") },
              { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status === "COMPLETED" ? "done" : r.status === "BOOKED" ? "approved" : "closed"} label={r.status.toLowerCase()} /> },
              { key: "summary_notes", header: "Meeting summary", render: (r) => (r.status === "COMPLETED" && r.summary_notes) || "—" },
              { key: "cancel", header: "", render: (r) => (upcoming(r) ? <Button size="sm" variant="outline" onClick={() => setDropping(r)}>Cancel Slot</Button> : null) },
            ]}
          />
        )}
      </Loaded>
      <ConfirmModal open={!!dropping} title="Cancel this meeting?" message="The slot goes back to other parents." confirmLabel="Cancel meeting" cancelLabel="Keep it"
        danger pending={cancel.isPending} onConfirm={() => dropping && cancel.mutate(dropping.id)} onCancel={() => setDropping(null)} />
    </section>
  );
}
