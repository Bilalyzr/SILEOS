/** Syllabus Unit Drawer: ordered unit checklist with topics, completion toggle and completion timestamps. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpen, CheckCircle2, Trash2 } from "lucide-react";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { CampusOsEmpty, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { AddUnitForm } from "./AddUnitForm";
import { keys, removeUnit, setUnitDone } from "./courses-api";
import { formatDateTime, formatSyllabusProgress, sortSyllabusUnits } from "./courses-helpers";
import type { AssignedCourse, SyllabusUnit } from "./courses-types";
import { ProgressBar } from "./Fields";

interface Props { iid: number; course: AssignedCourse | null; units: readonly SyllabusUnit[]; onClose: () => void }

export function SyllabusDrawer({ iid, course, units, onClose }: Props) {
  const client = useQueryClient();
  const [removing, setRemoving] = useState<SyllabusUnit | null>(null);
  const refresh = () => {
    void client.invalidateQueries({ queryKey: keys.units(iid) });
    void client.invalidateQueries({ queryKey: keys.courses(iid) });
  };
  const toggle = useMutation({ mutationFn: (u: SyllabusUnit) => setUnitDone(iid, u.id, !u.is_completed), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (u: SyllabusUnit) => removeUnit(iid, u.id), onSuccess: () => { setRemoving(null); refresh(); } });
  const mine = course ? sortSyllabusUnits(units.filter((u) => u.course_id === course.course_id)) : [];

  return (
    <DetailDrawer open={course !== null} onClose={onClose} title={course ? `${course.course_code} · ${course.course_name}` : "Syllabus"}>
      {course ? (
        <div className="space-y-4">
          <ProgressBar pct={course.syllabus_pct} label={formatSyllabusProgress(course)} />
          {toggle.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(toggle.error, "Could not update the unit.")}</p> : null}
          {mine.length === 0 ? (
            <CampusOsEmpty icon={BookOpen} title="No syllabus units yet" description="Add the first unit below to start tracking progress." />
          ) : (
            <ol className="space-y-2" aria-label="Syllabus units">
              {mine.map((u) => (
                <li key={u.id} className="rounded-lg border border-ink-900/10 bg-white p-3">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 accent-copper-500"
                      checked={u.is_completed}
                      disabled={toggle.isPending}
                      onChange={() => toggle.mutate(u)}
                      aria-label={`Unit ${u.unit_no} ${u.title} completed`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink-900">Unit {u.unit_no}: {u.title}</p>
                      {u.topics.length ? <ul className="mt-1 list-disc pl-4 text-xs text-ink-600">{u.topics.map((t) => <li key={t}>{t}</li>)}</ul> : null}
                      {u.is_completed ? (
                        <p className="mt-1 flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 size={12} aria-hidden="true" /> Completed {formatDateTime(u.completed_at)}</p>
                      ) : null}
                    </div>
                    <button type="button" className="text-ink-400 hover:text-rose-600" aria-label={`Remove unit ${u.unit_no}`} onClick={() => setRemoving(u)}><Trash2 size={14} /></button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <AddUnitForm iid={iid} courseId={course.course_id} />
        </div>
      ) : null}
      <ConfirmModal
        open={removing !== null} danger title="Remove this unit?" confirmLabel="Remove" pending={remove.isPending}
        message={<>{removing ? `Unit ${removing.unit_no}: ${removing.title}` : ""} will be removed from the syllabus. {remove.isError ? errorMessage(remove.error, "") : ""}</>}
        onCancel={() => setRemoving(null)} onConfirm={() => removing && remove.mutate(removing)}
      />
    </DetailDrawer>
  );
}
