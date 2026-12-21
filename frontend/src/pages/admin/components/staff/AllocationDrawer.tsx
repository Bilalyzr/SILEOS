import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { Button } from "@/components/ui/button";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { WorkloadRow } from "@/types/campus-admin";
import { Field, Meter, Section, TextInput, notify } from "../shared/kit";

/** Choose the batches and courses a teacher carries. Saving updates what camp_teacher sees. */
export function AllocationDrawer({ institutionId, teacher, onClose }: { institutionId: number; teacher: WorkloadRow | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [batchIds, setBatchIds] = React.useState<number[]>([]);
  const [courseIds, setCourseIds] = React.useState<number[]>([]);
  const [cap, setCap] = React.useState("0");
  React.useEffect(() => { if (teacher) { setBatchIds(teacher.batch_ids); setCourseIds(teacher.course_ids); setCap(String(teacher.max_weekly_hours)); } }, [teacher]);
  const batches = useQuery({ queryKey: ["desk-batches", institutionId], queryFn: () => campusAdmin.batches(institutionId), enabled: teacher !== null });
  const courses = useQuery({ queryKey: ["desk-courses", institutionId], queryFn: () => campusAdmin.courses(institutionId), enabled: teacher !== null });
  const save = useMutation({
    mutationFn: () => campusAdmin.allocate(institutionId, teacher!.member_id, { batch_ids: batchIds, course_ids: courseIds, max_weekly_hours: Number(cap) || 0 }),
    onSuccess: () => { notify.ok("Allocation saved"); void qc.invalidateQueries({ queryKey: ["desk-workload", institutionId] }); onClose(); },
    onError: notify.fail,
  });
  const flip = (list: number[], set: (v: number[]) => void, id: number) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  return (
    <DetailDrawer open={teacher !== null} onClose={onClose} title={teacher ? `Allocate ${teacher.name}` : "Allocate"}
      footer={<Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save allocation"}</Button>}>
      {teacher ? (
        <div className="space-y-5">
          <div className="space-y-1">
            <p className="text-sm text-ink-700"><b className="tabular-nums">{teacher.weekly_hours}</b> of <b className="tabular-nums">{Number(cap) || "no cap"}</b> weekly hours on the timetable</p>
            <Meter value={teacher.weekly_hours} max={Number(cap) || 0} tone={Number(cap) && teacher.weekly_hours > Number(cap) ? "bad" : "ok"} />
          </div>
          <Field label="Weekly hour cap" hint="0 removes the cap."><TextInput type="number" min={0} max={80} value={cap} onChange={(e) => setCap(e.target.value)} /></Field>
          <Section title="Batches">
            <ul className="space-y-1">{(batches.data ?? []).filter((b) => b.status === "ACTIVE").map((b) => (
              <li key={b.id}><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={batchIds.includes(b.id)} onChange={() => flip(batchIds, setBatchIds, b.id)} />{b.name} <span className="text-ink-500">{b.academic_year}</span></label></li>
            ))}</ul>
          </Section>
          <Section title="Courses">
            {(courses.data ?? []).length === 0 ? <p className="text-sm text-ink-500">No courses created yet.</p> : (
              <ul className="space-y-1">{(courses.data ?? []).map((c) => (
                <li key={c.id}><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={courseIds.includes(c.id)} onChange={() => flip(courseIds, setCourseIds, c.id)} />{c.title}</label></li>
              ))}</ul>
            )}
          </Section>
        </div>
      ) : null}
    </DetailDrawer>
  );
}
