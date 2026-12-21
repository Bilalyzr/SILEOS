import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAcademics } from "@/api/campus-admin-academics";
import { Field, NativeSelect, TextInput, notify } from "../shared/kit";

const BLANK = { course_id: "", batch_id: "", exam_date: "", start_time: "09:00", end_time: "12:00", hall: "", seating_capacity: "60", max_marks: "100", pass_marks: "40" };

/** One exam sitting: course, batch, date, session, hall and its seating. The server blocks a busy hall, a busy batch and a hall too small for the batch. */
export function PaperModal({ institutionId, cycleId, open, onClose }: { institutionId: number; cycleId: number; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  React.useEffect(() => { if (open) setForm(BLANK); }, [open]);
  const courses = useQuery({ queryKey: ["desk-courses", institutionId], queryFn: () => campusAcademics.courses(institutionId), enabled: open });
  const batches = useQuery({ queryKey: ["desk-batches", institutionId], queryFn: () => campusAcademics.batches(institutionId), enabled: open });
  const set = (k: keyof typeof BLANK) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const add = useMutation({
    mutationFn: () => campusAcademics.addPaper(institutionId, {
      exam_cycle_id: cycleId, course_id: Number(form.course_id), batch_id: Number(form.batch_id), exam_date: form.exam_date, start_time: form.start_time, end_time: form.end_time,
      hall: form.hall.trim(), seating_capacity: Number(form.seating_capacity) || 0, max_marks: Number(form.max_marks), pass_marks: Number(form.pass_marks),
    }),
    onSuccess: () => { notify.ok("Scheduled. Students and invigilators see it now"); for (const k of ["desk-schedule", "desk-moderation"]) void qc.invalidateQueries({ queryKey: [k, institutionId] }); onClose(); },
    onError: notify.fail,
  });
  const ready = form.course_id && form.batch_id && form.exam_date && form.hall.trim() && form.end_time > form.start_time;
  const input = (k: keyof typeof BLANK, label: string, type = "text", hint?: string) => <Field label={label} hint={hint}><TextInput type={type} value={form[k]} onChange={(e) => set(k)(e.target.value)} /></Field>;
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Add to exam schedule" size="lg"
      actions={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!ready || add.isPending} onClick={() => add.mutate()}>{add.isPending ? "Scheduling…" : "Schedule exam"}</Button></>}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Course"><NativeSelect value={form.course_id} onChange={set("course_id")} placeholder="Select a course" options={(courses.data ?? []).map((c) => ({ value: String(c.id), label: `${c.code ? `${c.code} · ` : ""}${c.title}` }))} /></Field>
        <Field label="Batch"><NativeSelect value={form.batch_id} onChange={set("batch_id")} placeholder="Select a batch" options={(batches.data ?? []).filter((b) => b.status === "ACTIVE").map((b) => ({ value: String(b.id), label: `${b.name} (${b.current_strength} students)` }))} /></Field>
        {input("exam_date", "Date", "date")}{input("hall", "Exam hall")}
        {input("start_time", "Starts", "time")}{input("end_time", "Ends", "time")}
        {input("seating_capacity", "Seating capacity", "number", "0 means not checked")}{input("max_marks", "Maximum marks", "number")}
        {input("pass_marks", "Pass marks", "number")}
      </div>
    </GlassDialog>
  );
}
