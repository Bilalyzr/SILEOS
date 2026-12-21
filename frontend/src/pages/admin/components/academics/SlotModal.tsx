import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { MasterSlot } from "@/types/campus-admin";
import type { Course } from "@/types/campus-academics";
import { DAYS, Field, NativeSelect, TextInput, notify } from "../shared/kit";
import type { Period } from "./grid";

function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = React.useState(value);
  React.useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export interface SlotTarget { batchId: number; day: number; period: Period; slot: MasterSlot | null }

/** Assign or edit one cell. The server checks the teacher, room and batch live; a clash blocks saving. */
export function SlotModal({ institutionId, target, courses, teachers, rooms, onClose }: {
  institutionId: number; target: SlotTarget | null; courses: readonly Course[]; teachers: readonly { value: string; label: string }[]; rooms: readonly string[]; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [courseId, setCourseId] = React.useState("");
  const [teacherId, setTeacherId] = React.useState("");
  const [room, setRoom] = React.useState("");
  React.useEffect(() => {
    if (!target) return;
    setCourseId(target.slot?.course_id ? String(target.slot.course_id) : "");
    setTeacherId(target.slot ? String(target.slot.teacher_member_id) : "");
    setRoom(target.slot?.room_no ?? "");
  }, [target]);
  const body = React.useMemo(() => target && ({
    batch_id: target.batchId, course_id: courseId ? Number(courseId) : null, teacher_member_id: Number(teacherId) || 0, room_no: room.trim(),
    day_of_week: target.day, period_no: target.period.no, start_time: target.period.start, end_time: target.period.end, status: "REGULAR",
  }), [target, courseId, teacherId, room]);
  const probe = useDebounced(body);
  const check = useQuery({
    queryKey: ["slot-check", institutionId, probe, target?.slot?.id],
    queryFn: () => campusAcademics.checkSlot(institutionId, probe as object, target?.slot?.id),
    enabled: !!probe && probe.teacher_member_id > 0,
  });
  const settling = body !== probe || check.isFetching;
  const clashes = check.data?.clashes ?? [];
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["desk-slots"] }); onClose(); };
  const save = useMutation({ mutationFn: () => campusAcademics.saveSlot(institutionId, body as object, target?.slot?.id), onSuccess: () => { notify.ok("Slot saved"); refresh(); }, onError: notify.fail });
  const remove = useMutation({ mutationFn: () => campusAcademics.deleteSlot(institutionId, target!.slot!.id), onSuccess: () => { notify.ok("Slot cleared"); refresh(); }, onError: notify.fail });
  const blocked = !teacherId || settling || clashes.length > 0 || save.isPending;
  return (
    <GlassDialog
      open={target !== null} onOpenChange={(o) => !o && onClose()} data-testid="slot-modal"
      title={target ? `${target.slot ? "Edit" : "Assign"} slot · ${DAYS[target.day]} period ${target.period.no}` : "Slot"}
      description={target ? `${target.period.start}–${target.period.end}` : undefined}
      actions={<>
        {target?.slot ? <Button variant="outline" disabled={remove.isPending} onClick={() => remove.mutate()}>Clear slot</Button> : null}
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={blocked} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save slot"}</Button>
      </>}
    >
      <div className="space-y-3">
        <Field label="Course"><NativeSelect value={courseId} onChange={setCourseId} placeholder="Select a course" options={courses.map((c) => ({ value: String(c.id), label: `${c.code ? `${c.code} · ` : ""}${c.title}` }))} /></Field>
        <Field label="Teacher"><NativeSelect value={teacherId} onChange={setTeacherId} placeholder="Select a teacher" options={teachers} /></Field>
        <Field label="Room no"><TextInput list="slot-rooms" value={room} onChange={(e) => setRoom(e.target.value)} /><datalist id="slot-rooms">{rooms.map((r) => <option key={r} value={r} />)}</datalist></Field>
        <div role="status" aria-live="polite" data-testid="clash-feedback" className="min-h-[2.5rem] text-sm">
          {!teacherId ? <span className="text-ink-500">Choose a teacher to check availability.</span>
            : settling ? <span className="text-ink-500">Checking…</span>
            : clashes.length === 0 ? <span className="text-green-700">No clash. This teacher, room and batch are free.</span>
            : <ul className="space-y-1 text-red-700">{clashes.map((c, i) => <li key={i}>⚠ {c.message}</li>)}</ul>}
        </div>
      </div>
    </GlassDialog>
  );
}
