/** Tab 2 — Batch Notices: post a class notice and browse the published history (newest first). */
import { useState } from "react";
import { Paperclip, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CampusOsEmpty, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import type { AssignedCourse } from "../courses/courses-types";
import { openNoticeAttachment } from "./batches-api";
import { formatDate } from "./batches-helpers";
import { PRIORITY_LABELS, type BatchNotice, type TeacherBatch } from "./batches-types";
import { NoticeModal } from "./NoticeModal";

const TONE = { NORMAL: "neutral", IMPORTANT: "warning", URGENT: "danger" } as const;

interface Props { iid: number; batches: readonly TeacherBatch[]; courses: readonly AssignedCourse[]; notices: readonly BatchNotice[] }

export function NoticesTab({ iid, batches, courses, notices }: Props) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const rows = [...notices].sort((a, b) => b.published_at.localeCompare(a.published_at));
  const openFile = (n: BatchNotice) => { setError(""); openNoticeAttachment(iid, n.attachment_url ?? "").catch((e) => setError(errorMessage(e, "Could not open the attachment."))); };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button type="button" onClick={() => setOpen(true)} disabled={batches.length === 0}><Plus size={14} aria-hidden="true" /> Post Class Notice</Button>
      </div>
      {error ? <p role="alert" className="text-sm text-rose-600">{error}</p> : null}
      {rows.length === 0 ? <CampusOsEmpty title="No notices yet" description="Notices you post reach every student in the chosen batch." /> : (
        <ul className="space-y-3" aria-label="Published notices">
          {rows.map((n) => (
            <li key={n.id} className="rounded-xl border border-ink-900/10 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-ink-900">{n.title}</h3>
                <Badge variant="neutral" size="sm">{n.batch_name}</Badge>
                <Badge variant={TONE[n.priority]} size="sm">{PRIORITY_LABELS[n.priority]}</Badge>
                <span className="ml-auto text-xs tabular-nums text-ink-500">{formatDate(n.published_at)}</span>
              </div>
              <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm text-ink-700">{n.body}</p>
              {n.attachment_url ? (
                <Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => openFile(n)}><Paperclip size={14} aria-hidden="true" /> Open attachment</Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <NoticeModal iid={iid} open={open} batches={batches} courses={courses} defaultBatchId={batches[0]?.id ?? null} onClose={() => setOpen(false)} />
    </div>
  );
}
