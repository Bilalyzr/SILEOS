import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { Course } from "@/types/campus-academics";
import { Field, NativeSelect, TextInput, notify } from "../shared/kit";

const BLANK = { code: "", title: "", credits: "3", department_id: "", total_units: "5" };

export function CourseModal({ institutionId, course, open, onClose }: { institutionId: number; course: Course | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  React.useEffect(() => {
    if (open) setForm(course ? { code: course.code, title: course.title, credits: String(course.credits), department_id: course.department_id ? String(course.department_id) : "", total_units: String(course.total_units) } : BLANK);
  }, [open, course]);
  const departments = useQuery({ queryKey: ["desk-departments", institutionId], queryFn: () => campusAcademics.departments(institutionId), enabled: open });
  const set = (k: keyof typeof BLANK) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const save = useMutation({
    mutationFn: () => campusAcademics.saveCourse(institutionId, { code: form.code.trim(), title: form.title.trim(), credits: Number(form.credits) || 0, department_id: form.department_id ? Number(form.department_id) : null, total_units: Number(form.total_units) || 0 }, course?.id),
    onSuccess: () => { notify.ok("Course saved"); for (const k of ["desk-courses", "desk-syllabus"]) void qc.invalidateQueries({ queryKey: [k, institutionId] }); onClose(); },
    onError: notify.fail,
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title={course ? `Edit ${course.title}` : "Add course"}
      actions={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={form.title.trim().length < 2 || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save course"}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Code"><TextInput value={form.code} onChange={(e) => set("code")(e.target.value.toUpperCase())} /></Field>
        <Field label="Title"><TextInput value={form.title} onChange={(e) => set("title")(e.target.value)} /></Field>
        <Field label="Credits"><TextInput type="number" min={0} value={form.credits} onChange={(e) => set("credits")(e.target.value)} /></Field>
        <Field label="Total units" hint="Planned syllabus units"><TextInput type="number" min={0} value={form.total_units} onChange={(e) => set("total_units")(e.target.value)} /></Field>
        <Field label="Department"><NativeSelect value={form.department_id} onChange={set("department_id")} placeholder="None" options={(departments.data ?? []).map((d) => ({ value: String(d.id), label: d.name }))} /></Field>
      </div>
    </GlassDialog>
  );
}
