/** One circular: body, attachment and the parent's acknowledgment. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { Button } from "@/components/ui/button";
import type { ParentChild, ParentNotice } from "@/types/parent";
import { childKey } from "../context/ParentChildContext";
import { day } from "./parts";
import { downloadBlob } from "./download";

export function NoticeDrawer({ child, notice, onClose }: { child: ParentChild; notice: ParentNotice | null; onClose: () => void }) {
  const client = useQueryClient();
  const ack = useMutation({
    mutationFn: (id: number) => parentService.acknowledgeNotice(child.student_id, id, child.institution_id),
    onSuccess: () => client.invalidateQueries({ queryKey: ["parent-child", childKey(child)] }),
  });
  const file = useMutation({
    mutationFn: async (n: ParentNotice) => downloadBlob(await parentService.noticeFile(child.student_id, child.institution_id, n.id), n.attachment_file ?? "circular"),
  });
  const failed = ack.error ?? file.error;
  return (
    <DetailDrawer
      open={!!notice}
      title={notice?.title ?? "Circular"}
      onClose={onClose}
      footer={notice && (notice.acknowledged_at
        ? <p className="text-sm text-emerald-700">Acknowledged on {day(notice.acknowledged_at)}</p>
        : <Button disabled={ack.isPending} onClick={() => ack.mutate(notice.id)}>Acknowledge Circular</Button>)}
    >
      {notice && (
        <div className="space-y-3 text-sm text-slate-700">
          <p className="text-xs text-slate-500">{notice.category.toLowerCase()} · {day(notice.published_at)}</p>
          <p className="whitespace-pre-line">{notice.body}</p>
          {notice.attachment_url && <a className="underline" href={notice.attachment_url} target="_blank" rel="noreferrer">Open attachment</a>}
          {notice.attachment_file && <Button variant="outline" disabled={file.isPending} onClick={() => file.mutate(notice)}>Download attachment</Button>}
          {failed && <p role="alert" className="text-red-600">{errorMessage(failed, "That did not work. Try again.")}</p>}
        </div>
      )}
    </DetailDrawer>
  );
}
