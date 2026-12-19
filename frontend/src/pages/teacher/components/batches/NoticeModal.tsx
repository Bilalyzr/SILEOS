/** "Post Class Notice" modal: target batch/course, priority, title, body and an optional attachment. */
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import type { AssignedCourse } from "../courses/courses-types";
import { Field, SelectBox } from "../courses/Fields";
import { batchKeys, postNotice, uploadNoticeFile } from "./batches-api";
import { validateNotice, type NoticeForm } from "./batches-helpers";
import { PRIORITY_LABELS, type NoticePriority, type TeacherBatch } from "./batches-types";

const PRIORITIES = (Object.keys(PRIORITY_LABELS) as NoticePriority[]).map((p) => ({ value: p, label: PRIORITY_LABELS[p] }));
const blank: NoticeForm = { batchId: "", courseId: "", priority: "NORMAL", title: "", body: "", link: "" };

interface Props { iid: number; open: boolean; batches: readonly TeacherBatch[]; courses: readonly AssignedCourse[]; defaultBatchId: number | null; onClose: () => void }

export function NoticeModal({ iid, open, batches, courses, defaultBatchId, onClose }: Props) {
  const client = useQueryClient();
  const [form, setForm] = useState<NoticeForm>(blank);
  const [file, setFile] = useState<File | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTouched(false);
    setFile(null);
    setForm({ ...blank, batchId: defaultBatchId ? String(defaultBatchId) : "" });
  }, [open, defaultBatchId]);

  const errors = validateNotice(form, file);
  const invalid = Object.values(errors).some(Boolean);
  const set = <K extends keyof NoticeForm>(k: K, v: NoticeForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const courseOptions = courses.filter((c) => String(c.batch_id) === form.batchId).map((c) => ({ value: c.course_id, label: `${c.course_code} · ${c.course_name}` }));

  const save = useMutation({
    mutationFn: async () => {
      const attachment = file ? await uploadNoticeFile(iid, file) : form.link.trim() || null;
      return postNotice(iid, {
        batch_id: Number(form.batchId), course_id: form.courseId ? Number(form.courseId) : null,
        title: form.title.trim(), body: form.body.trim(), priority: form.priority, attachment,
      });
    },
    onSuccess: () => { void client.invalidateQueries({ queryKey: batchKeys.notices(iid) }); onClose(); },
  });

  return (
    <GlassDialog open={open} onOpenChange={(o) => (!o && !save.isPending ? onClose() : undefined)} title="Post class notice" size="md">
      <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); setTouched(true); if (!invalid) save.mutate(); }}>
        <Field label="Batch" error={touched ? errors.batch : ""}>
          <SelectBox value={form.batchId} placeholder="Select a batch" options={batches.map((b) => ({ value: b.id, label: b.name }))}
            onChange={(e) => setForm((f) => ({ ...f, batchId: e.target.value, courseId: "" }))} />
        </Field>
        <Field label="Course (optional)"><SelectBox value={form.courseId} placeholder="Whole batch" options={courseOptions} onChange={(e) => set("courseId", e.target.value)} /></Field>
        <Field label="Priority"><SelectBox value={form.priority} options={PRIORITIES} onChange={(e) => set("priority", e.target.value as NoticePriority)} /></Field>
        <Field label="Title" error={touched ? errors.title : ""}><Input value={form.title} maxLength={200} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Notice" error={touched ? errors.body : ""}>
          <textarea value={form.body} rows={4} maxLength={5000} onChange={(e) => set("body", e.target.value)}
            className="w-full rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-copper-500" />
        </Field>
        <Field label="Attach a file (up to 25 MB)" error={touched ? errors.attachment : ""}>
          <input type="file" aria-label="Attachment file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
        </Field>
        <Field label="…or an https link"><Input value={form.link} inputMode="url" placeholder="https://" disabled={file !== null} onChange={(e) => set("link", e.target.value)} /></Field>
        {save.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(save.error, "Could not post the notice.")}</p> : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Posting…" : "Post notice"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
