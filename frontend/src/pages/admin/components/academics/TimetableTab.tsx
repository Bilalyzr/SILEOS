import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { MasterSlot } from "@/types/campus-admin";
import { NativeSelect, Pills } from "../shared/kit";
import { periodsFor, defaultPeriod } from "./grid";
import { PublishModal } from "./PublishModal";
import { SlotModal, type SlotTarget } from "./SlotModal";
import { TimetableGrid } from "./TimetableGrid";

type View = "batch" | "teacher" | "room";

export function TimetableTab({ institutionId }: { institutionId: number }) {
  const [view, setView] = React.useState<View>("batch");
  const [key, setKey] = React.useState("");
  const [target, setTarget] = React.useState<SlotTarget | null>(null);
  const [publishing, setPublishing] = React.useState(false);
  const batches = useQuery({ queryKey: ["desk-batches", institutionId], queryFn: () => campusAcademics.batches(institutionId) });
  const staff = useQuery({ queryKey: ["desk-staff", institutionId], queryFn: () => campusAcademics.staff(institutionId) });
  const courses = useQuery({ queryKey: ["desk-courses", institutionId], queryFn: () => campusAcademics.courses(institutionId) });
  const rooms = useQuery({ queryKey: ["desk-rooms", institutionId], queryFn: () => campusAcademics.rooms(institutionId) });
  const everyone = useQuery({ queryKey: ["desk-slots", institutionId, "all"], queryFn: () => campusAcademics.slots(institutionId, {}) });
  const teachers = (staff.data ?? []).filter((s) => s.member_role === "teacher").map((s) => ({ value: String(s.id), label: s.name }));
  const batchOptions = (batches.data ?? []).filter((b) => b.status === "ACTIVE").map((b) => ({ value: String(b.id), label: `${b.name} · ${b.academic_year}` }));
  const options = view === "batch" ? batchOptions : view === "teacher" ? teachers : (rooms.data ?? []).map((r) => ({ value: r, label: r }));
  const all = everyone.data ?? [];
  const shown = !key ? [] : all.filter((s) => (view === "batch" ? String(s.batch_id) === key : view === "teacher" ? String(s.teacher_member_id) === key : s.room_no.toLowerCase() === key.toLowerCase()));
  const nameOf = (id: number | null, list: readonly { value: string; label: string }[]) => list.find((o) => o.value === String(id))?.label ?? "—";
  const courseOf = (s: MasterSlot) => courses.data?.find((c) => c.id === s.course_id)?.title ?? "Class";
  const label = (s: MasterSlot) => ({
    title: courseOf(s),
    sub: view === "batch" ? `${nameOf(s.teacher_member_id, teachers)} · ${s.room_no || "no room"}` : view === "teacher" ? `${nameOf(s.batch_id, batchOptions)} · ${s.room_no || "no room"}` : `${nameOf(s.batch_id, batchOptions)} · ${nameOf(s.teacher_member_id, teachers)}`,
  });
  const onCell = (day: number, period: { no: number; start: string; end: string }, slot: MasterSlot | null) => {
    const batchId = slot ? slot.batch_id : view === "batch" ? Number(key) : 0;
    if (!batchId) return;
    setTarget({ batchId, day, period: period.start ? period : defaultPeriod(period.no), slot });
  };
  if (everyone.isError) return <CampusOsError message="The timetable could not be loaded." retry={() => void everyone.refetch()} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Pills<View> value={view} onChange={(v) => { setView(v); setKey(""); }} items={[{ key: "batch", label: "Batch View", count: batchOptions.length }, { key: "teacher", label: "Teacher View", count: teachers.length }, { key: "room", label: "Room View", count: rooms.data?.length ?? 0 }]} />
        <div className="w-64"><NativeSelect value={key} onChange={setKey} placeholder={view === "batch" ? "Select a batch" : view === "teacher" ? "Select a teacher" : "Select a room"} options={options} /></div>
        <PermissionGate permission="academics.timetable.manage"><Button variant="outline" className="ml-auto" onClick={() => setPublishing(true)}>Publish to calendars</Button></PermissionGate>
      </div>
      {!key ? <p className="rounded-lg border border-dashed border-ink-900/20 p-6 text-sm text-ink-500">Pick a {view} to see its week.</p> : (
        <>
          {view !== "batch" ? <p className="text-xs text-ink-500">Occupancy across every batch. Click a booked cell to edit it; to add classes, use the Batch View.</p> : null}
          <TimetableGrid slots={shown} periods={periodsFor(all)} label={label} onCell={onCell} />
        </>
      )}
      <SlotModal institutionId={institutionId} target={target} courses={courses.data ?? []} teachers={teachers} rooms={rooms.data ?? []} onClose={() => setTarget(null)} />
      <PublishModal institutionId={institutionId} open={publishing} onClose={() => setPublishing(false)} />
    </div>
  );
}
