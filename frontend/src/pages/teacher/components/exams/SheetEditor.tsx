/** Editable marks sheet for one paper: summary, lock/published banners, Save Draft and Submit & Lock Marks. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { keys, saveSheet } from "./exams-api";
import type { MarkSheet } from "./exams-types";
import { MarksGrid } from "./MarksGrid";
import { buildEntries, draftsFromRows, isDirty, summarize, type RowDraft } from "./marks-helpers";

export const formatWhen = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
};

export function SheetEditor({ iid, sheet }: { iid: number; sheet: MarkSheet }) {
  const client = useQueryClient();
  const { paper, rows } = sheet;
  const [drafts, setDrafts] = useState<Record<number, RowDraft>>(() => draftsFromRows(rows));
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState("");
  const [blocked, setBlocked] = useState("");
  const published = paper.exam_status === "published";
  const readOnly = paper.locked || published;
  const sum = summarize(rows, drafts, paper.max_marks);
  const dirty = isDirty(rows, drafts);

  const save = useMutation({
    mutationFn: (submit: boolean) => saveSheet(iid, paper.paper_id, buildEntries(rows, drafts, paper.max_marks), submit),
    onSuccess: (next, submit) => {
      client.setQueryData(keys.sheet(iid, paper.paper_id), next);
      void client.invalidateQueries({ queryKey: keys.papers(iid) });
      void client.invalidateQueries({ queryKey: keys.upcoming(iid) });
      setConfirming(false);
      setMessage(submit ? "Marks submitted and locked." : "Draft saved.");
    },
    onError: () => setConfirming(false),
  });

  const change = (memberId: number, patch: Partial<RowDraft>) => {
    setMessage(""); setBlocked("");
    setDrafts((d) => ({ ...d, [memberId]: { ...d[memberId], ...patch } }));
  };
  const draft = () => {
    setMessage("");
    if (sum.invalid) { setBlocked(`Fix ${sum.invalid} invalid mark${sum.invalid === 1 ? "" : "s"} (0 – ${paper.max_marks}) before saving.`); return; }
    setBlocked("");
    save.mutate(false);
  };
  const canSubmit = !readOnly && sum.blank === 0 && sum.invalid === 0 && rows.length > 0;

  return (
    <div className="space-y-3">
      {paper.locked ? (
        <p role="status" className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <Lock size={14} aria-hidden="true" /> Locked on {formatWhen(paper.locked_at)} — contact the Exam Controller to unlock.
        </p>
      ) : published ? (
        <p role="status" className="rounded-lg border border-ink-900/15 bg-limestone-100 px-3 py-2 text-sm text-ink-800">Results for this exam are published, so the sheet is read-only.</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-800">
        <span className="tabular-nums">Marked <strong>{sum.marked}</strong> / {sum.total}</span>
        <span className="tabular-nums">Absent <strong>{sum.absent}</strong></span>
        <span className="tabular-nums">Class average <strong>{sum.average === null ? "—" : `${sum.average.toFixed(1)} / ${paper.max_marks}`}</strong></span>
        <span className="tabular-nums text-ink-500">Pass {paper.pass_marks} · Max {paper.max_marks}</span>
        {dirty && !readOnly ? <span className="rounded-pill bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Unsaved changes</span> : null}
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="outline" disabled={readOnly || save.isPending} onClick={draft}>Save Draft</Button>
          <Button type="button" disabled={!canSubmit || save.isPending} onClick={() => setConfirming(true)}>Submit &amp; Lock Marks</Button>
        </div>
      </div>
      {blocked ? <p role="alert" className="text-sm text-rose-600">{blocked}</p> : null}
      {save.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(save.error, "Could not save the marks.")}</p> : null}
      {message ? <p role="status" className="text-sm text-emerald-700">{message}</p> : null}
      <MarksGrid rows={rows} drafts={drafts} max={paper.max_marks} passMarks={paper.pass_marks} disabled={readOnly || save.isPending} onChange={change} />
      <ConfirmModal open={confirming} danger title="Submit & lock marks?" confirmLabel="Submit & Lock" pending={save.isPending}
        message="Once locked, this sheet can no longer be edited. Only the Exam Controller (owner/admin) can unlock it. Make sure every mark is correct."
        onConfirm={() => save.mutate(true)} onCancel={() => setConfirming(false)} />
    </div>
  );
}
