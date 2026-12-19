/** "Publish Material" / edit modal: course, unit, title, type, file upload or https link, publish toggle. */
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { keys, patchMaterial, publishMaterial, uploadMaterialFile } from "./courses-api";
import { isHttpUrl, sortSyllabusUnits } from "./courses-helpers";
import { MATERIAL_TYPE_LABELS, type AssignedCourse, type MaterialType, type StudyMaterial, type SyllabusUnit } from "./courses-types";
import { Field, SelectBox } from "./Fields";

interface Props {
  iid: number;
  open: boolean;
  material: StudyMaterial | null;
  courses: readonly AssignedCourse[];
  units: readonly SyllabusUnit[];
  defaultCourseId: number | null;
  onClose: () => void;
}

const TYPE_OPTIONS = (Object.keys(MATERIAL_TYPE_LABELS) as MaterialType[]).map((t) => ({ value: t, label: MATERIAL_TYPE_LABELS[t] }));
const blank = { courseId: "", unitId: "", title: "", type: "PDF" as MaterialType, url: "", publish: true };

export function MaterialModal({ iid, open, material, courses, units, defaultCourseId, onClose }: Props) {
  const client = useQueryClient();
  const [form, setForm] = useState(blank);
  const [file, setFile] = useState<File | null>(null);
  const [touched, setTouched] = useState(false);
  const editing = material !== null;

  useEffect(() => {
    if (!open) return;
    setTouched(false);
    setFile(null);
    setForm(material
      ? { courseId: String(material.course_id), unitId: material.unit_id ? String(material.unit_id) : "", title: material.title, type: material.material_type, url: material.file_url.startsWith("https://") ? material.file_url : "", publish: material.published }
      : { ...blank, courseId: defaultCourseId ? String(defaultCourseId) : "" });
  }, [open, material, defaultCourseId]);

  const unitOptions = sortSyllabusUnits(units.filter((u) => String(u.course_id) === form.courseId)).map((u) => ({ value: u.id, label: `Unit ${u.unit_no}: ${u.title}` }));
  const errors = {
    course: form.courseId ? "" : "Choose a course",
    title: form.title.trim() ? "" : "Enter a title",
    source: file || (editing && !form.url) || isHttpUrl(form.url) ? "" : "Upload a file or paste an https link",
  };
  const invalid = Object.values(errors).some(Boolean);

  const save = useMutation({
    mutationFn: async () => {
      const fileUrl = file ? await uploadMaterialFile(iid, file) : form.url.trim() || (material?.file_url ?? "");
      const unit_id = form.unitId ? Number(form.unitId) : null;
      if (material) return patchMaterial(iid, material.id, { unit_id, title: form.title.trim(), material_type: form.type, file_url: fileUrl, published: form.publish });
      return publishMaterial(iid, { course_id: Number(form.courseId), unit_id, title: form.title.trim(), material_type: form.type, file_url: fileUrl, publish_immediately: form.publish });
    },
    onSuccess: () => { void client.invalidateQueries({ queryKey: keys.materials(iid) }); onClose(); },
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <GlassDialog open={open} onOpenChange={(o) => (!o && !save.isPending ? onClose() : undefined)} title={editing ? "Edit material" : "Publish material"} size="md">
      <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); setTouched(true); if (!invalid) save.mutate(); }}>
        <Field label="Course" error={touched ? errors.course : ""}>
          <SelectBox value={form.courseId} disabled={editing} placeholder="Select a course" onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value, unitId: "" }))}
            options={courses.map((c) => ({ value: c.course_id, label: `${c.course_code} · ${c.course_name} (${c.batch_name})` }))} />
        </Field>
        <Field label="Unit (optional)"><SelectBox value={form.unitId} placeholder="General — no unit" options={unitOptions} onChange={(e) => set("unitId", e.target.value)} /></Field>
        <Field label="Title" error={touched ? errors.title : ""}><Input value={form.title} maxLength={200} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Type"><SelectBox value={form.type} options={TYPE_OPTIONS} onChange={(e) => set("type", e.target.value as MaterialType)} /></Field>
        <Field label="Upload a file (PDF, slides, video, image — up to 25 MB)" error={touched ? errors.source : ""}>
          <input type="file" accept=".pdf,.ppt,.pptx,.mp4,.webm,.png,.jpg,.jpeg" aria-label="File" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
        </Field>
        <Field label="…or an https link" hint={editing ? "Leave empty to keep the current file or link." : undefined}>
          <Input value={form.url} inputMode="url" placeholder="https://" onChange={(e) => set("url", e.target.value)} disabled={file !== null} />
        </Field>
        <label className="flex items-center gap-2 text-sm text-ink-800">
          <input type="checkbox" className="h-4 w-4 accent-copper-500" checked={form.publish} onChange={(e) => set("publish", e.target.checked)} />
          {editing ? "Published to students" : "Publish immediately"}
        </label>
        {save.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(save.error, "Could not save the material.")}</p> : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : editing ? "Save changes" : form.publish ? "Publish" : "Save draft"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
