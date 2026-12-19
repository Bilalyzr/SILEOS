/** Tab 2 — Study Materials Publisher: filter bar, publish modal and the materials table (preview / edit / delete). */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { keys, openMaterial, removeMaterial } from "./courses-api";
import { filterMaterials, formatDate, sortMaterials } from "./courses-helpers";
import { MATERIAL_TYPE_LABELS, type AssignedCourse, type MaterialType, type StudyMaterial, type SyllabusUnit } from "./courses-types";
import { SelectBox } from "./Fields";
import { MaterialModal } from "./MaterialModal";

interface Props { iid: number; courses: readonly AssignedCourse[]; units: readonly SyllabusUnit[]; materials: readonly StudyMaterial[] }

const TYPES = (Object.keys(MATERIAL_TYPE_LABELS) as MaterialType[]).map((t) => ({ value: t, label: MATERIAL_TYPE_LABELS[t] }));

export function MaterialsTab({ iid, courses, units, materials }: Props) {
  const client = useQueryClient();
  const [courseId, setCourseId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [type, setType] = useState("");
  const [modal, setModal] = useState<{ material: StudyMaterial | null } | null>(null);
  const [deleting, setDeleting] = useState<StudyMaterial | null>(null);
  const [previewError, setPreviewError] = useState("");

  const remove = useMutation({
    mutationFn: (m: StudyMaterial) => removeMaterial(iid, m.id),
    onSuccess: () => { setDeleting(null); void client.invalidateQueries({ queryKey: keys.materials(iid) }); },
  });
  const unitOptions = units.filter((u) => !courseId || String(u.course_id) === courseId).map((u) => ({ value: u.id, label: `Unit ${u.unit_no}: ${u.title}` }));
  const rows = sortMaterials(filterMaterials(materials, courseId ? Number(courseId) : null, unitId ? Number(unitId) : null, (type || null) as MaterialType | null));
  const courseName = (id: number) => courses.find((c) => c.course_id === id)?.course_name ?? "—";
  const preview = (m: StudyMaterial) => { setPreviewError(""); openMaterial(iid, m.file_url).catch((e) => setPreviewError(errorMessage(e, "Could not open the file."))); };

  const columns: DataTableColumn<StudyMaterial>[] = [
    { key: "title", header: "Title", render: (m) => <span className="font-medium text-ink-900">{m.title}</span> },
    { key: "course_id", header: "Course", render: (m) => courseName(m.course_id) },
    { key: "unit_no", header: "Unit", className: "w-20", render: (m) => (m.unit_no ? `Unit ${m.unit_no}` : "General") },
    { key: "material_type", header: "Type", className: "w-24", render: (m) => MATERIAL_TYPE_LABELS[m.material_type] ?? m.material_type },
    { key: "published", header: "Status", className: "w-28", render: (m) => <StatusBadge status={m.published ? "published" : "draft"} label={m.published ? "Published" : "Draft"} /> },
    { key: "uploaded_at", header: "Added", className: "w-28", render: (m) => formatDate(m.uploaded_at) },
    {
      key: "id", header: "", className: "w-32 text-right",
      render: (m) => (
        <span className="inline-flex gap-1">
          <Button type="button" size="sm" variant="ghost" aria-label={`Preview ${m.title}`} onClick={() => preview(m)}><Eye size={14} /></Button>
          <Button type="button" size="sm" variant="ghost" aria-label={`Edit ${m.title}`} onClick={() => setModal({ material: m })}><Pencil size={14} /></Button>
          <Button type="button" size="sm" variant="ghost" aria-label={`Delete ${m.title}`} onClick={() => setDeleting(m)}><Trash2 size={14} /></Button>
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56"><SelectBox aria-label="Course" value={courseId} placeholder="All courses" options={courses.map((c) => ({ value: c.course_id, label: `${c.course_code} · ${c.course_name}` }))} onChange={(e) => { setCourseId(e.target.value); setUnitId(""); }} /></div>
        <div className="w-52"><SelectBox aria-label="Unit" value={unitId} placeholder="All units" options={unitOptions} onChange={(e) => setUnitId(e.target.value)} /></div>
        <div className="w-40"><SelectBox aria-label="Material type" value={type} placeholder="All types" options={TYPES} onChange={(e) => setType(e.target.value)} /></div>
        <Button type="button" className="ml-auto" onClick={() => setModal({ material: null })} disabled={!courses.length}><Plus size={14} aria-hidden="true" /> Publish Material</Button>
      </div>
      {previewError ? <p role="alert" className="text-sm text-rose-600">{previewError}</p> : null}
      <DataTable<StudyMaterial> rows={rows} rowKey={(m) => m.id} columns={columns} searchKeys={["title"]} searchPlaceholder="Search materials…"
        emptyTitle="No study materials" emptyDescription="Publish a PDF, slides, video or link for your students." />
      <MaterialModal iid={iid} open={modal !== null} material={modal?.material ?? null} courses={courses} units={units} defaultCourseId={courseId ? Number(courseId) : null} onClose={() => setModal(null)} />
      <ConfirmModal open={deleting !== null} danger title="Delete this material?" confirmLabel="Delete" pending={remove.isPending}
        message={<>{deleting?.title} will be removed for students too. {remove.isError ? errorMessage(remove.error, "") : ""}</>}
        onCancel={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting)} />
    </div>
  );
}
