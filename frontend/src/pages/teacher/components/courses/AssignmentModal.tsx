/** "Create Assignment" modal: course, batch, title, instructions, due date/time, max marks, late toggle, save draft / publish. */
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { createAssignment, keys } from "./courses-api";
import { localToIso } from "./courses-helpers";
import type { AssignedCourse } from "./courses-types";
import { Field, SelectBox } from "./Fields";

const blank = { courseId: "", title: "", instructions: "", due: "", max: "", late: false };

export function validateAssignment(f: typeof blank, now = Date.now()): Record<string, string> {
  const due = f.due ? new Date(f.due).getTime() : NaN;
  const max = Number(f.max);
  return {
    course: f.courseId ? "" : "Choose a course",
    title: f.title.trim() ? "" : "Enter a title",
    due: Number.isNaN(due) ? "Pick a due date and time" : "",
    dueFuture: !Number.isNaN(due) && due <= now ? "Publish needs a future due date (or save as draft)" : "",
    max: f.max.trim() && Number.isInteger(max) && max >= 1 && max <= 1000 ? "" : "Max marks must be a whole number from 1 to 1000",
  };
}

export function AssignmentModal({ iid, open, courses, defaultCourseId, onClose }: { iid: number; open: boolean; courses: readonly AssignedCourse[]; defaultCourseId: number | null; onClose: () => void }) {
  const client = useQueryClient();
  const [form, setForm] = useState(blank);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) { setTouched(false); setForm({ ...blank, courseId: defaultCourseId ? String(defaultCourseId) : courses.length === 1 ? String(courses[0].course_id) : "" }); }
  }, [open, defaultCourseId, courses]);

  const course = courses.find((c) => String(c.course_id) === form.courseId);
  const errors = validateAssignment(form);
  const base = !errors.course && !errors.title && !errors.due && !errors.max;
  const save = useMutation({
    mutationFn: (draft: boolean) => createAssignment(iid, {
      course_id: Number(form.courseId), batch_id: course?.batch_id || null, title: form.title.trim(), instructions: form.instructions.trim(),
      due_at: localToIso(form.due) ?? "", max_marks: Number(form.max), allow_late: form.late, save_as_draft: draft,
    }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: keys.assignments(iid) }); onClose(); },
  });
  const submit = (draft: boolean) => { setTouched(true); if (base && (draft || !errors.dueFuture)) save.mutate(draft); };
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <GlassDialog open={open} onOpenChange={(o) => (!o && !save.isPending ? onClose() : undefined)} title="Create assignment" size="md">
      <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); submit(false); }}>
        <Field label="Course" error={touched ? errors.course : ""}>
          <SelectBox value={form.courseId} placeholder="Select a course" onChange={(e) => set("courseId", e.target.value)} options={courses.map((c) => ({ value: c.course_id, label: `${c.course_code} · ${c.course_name}` }))} />
        </Field>
        <Field label="Batch"><Input value={course?.batch_name ?? "—"} readOnly aria-readonly="true" /></Field>
        <Field label="Title" error={touched ? errors.title : ""}><Input value={form.title} maxLength={200} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Instructions"><Textarea rows={3} value={form.instructions} maxLength={5000} onChange={(e) => set("instructions", e.target.value)} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Due date & time" error={touched ? errors.due || errors.dueFuture : ""}><Input type="datetime-local" value={form.due} onChange={(e) => set("due", e.target.value)} /></Field>
          <Field label="Max marks" error={touched ? errors.max : ""}><Input type="number" inputMode="numeric" min={1} max={1000} step={1} value={form.max} onChange={(e) => set("max", e.target.value)} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-800">
          <input type="checkbox" className="h-4 w-4 accent-copper-500" checked={form.late} onChange={(e) => set("late", e.target.checked)} /> Allow late submissions
        </label>
        {save.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(save.error, "Could not create the assignment.")}</p> : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
          <Button type="button" variant="outline" onClick={() => submit(true)} disabled={save.isPending}>Save draft</Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Publish"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
