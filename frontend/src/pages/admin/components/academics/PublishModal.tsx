import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAcademics } from "@/api/campus-admin-academics";
import { Field, TextInput, notify } from "../shared/kit";

/** Publish the master timetable as weekly class events for teachers and students (holidays are skipped). */
export function PublishModal({ institutionId, open, onClose }: { institutionId: number; open: boolean; onClose: () => void }) {
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const run = useMutation({
    mutationFn: () => campusAcademics.publishTimetable(institutionId, from, to),
    onSuccess: (r) => { notify.ok(`${r.created} classes published${r.skipped_holidays ? `, ${r.skipped_holidays} holiday(s) skipped` : ""}`); onClose(); },
    onError: notify.fail,
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Publish timetable"
      description="Creates the weekly classes on the teacher and student calendars. Publishing again replaces what was published before."
      actions={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!from || !to || run.isPending} onClick={() => run.mutate()}>{run.isPending ? "Publishing…" : "Publish"}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="From"><TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To" hint="At most about six months."><TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
    </GlassDialog>
  );
}
