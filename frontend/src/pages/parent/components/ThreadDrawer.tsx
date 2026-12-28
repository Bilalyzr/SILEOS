/** One conversation: messages, reply and resolve. Opening it marks the replies read. */
import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { Button } from "@/components/ui/button";
import { day, Loaded } from "./parts";

export function ThreadDrawer({ threadId, onClose }: { threadId: number | null; onClose: () => void }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["parent-thread", threadId], queryFn: () => parentService.thread(threadId as number), enabled: threadId !== null });
  const [body, setBody] = useState("");
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["parent-threads"] });
    void client.invalidateQueries({ queryKey: ["parent-thread", threadId] });
  };
  const reply = useMutation({ mutationFn: () => parentService.reply(threadId as number, body), onSuccess: () => { setBody(""); refresh(); } });
  const resolve = useMutation({ mutationFn: () => parentService.resolveThread(threadId as number), onSuccess: refresh });
  const loaded = query.data?.id;
  useEffect(() => {
    if (loaded) void client.invalidateQueries({ queryKey: ["parent-threads"] });
  }, [loaded, client]);
  useEffect(() => setBody(""), [threadId]);
  const send = (e: FormEvent) => { e.preventDefault(); if (body.trim()) reply.mutate(); };
  const failed = reply.error ?? resolve.error;
  return (
    <DetailDrawer open={threadId !== null} title={query.data?.subject ?? "Conversation"} onClose={onClose} wide
      footer={query.data?.status === "OPEN" ? <Button variant="outline" disabled={resolve.isPending} onClick={() => resolve.mutate()}>Mark resolved</Button> : null}>
      {threadId !== null && (
        <Loaded query={query}>
          {(thread) => (
            <div className="space-y-3 text-sm">
              <p className="text-xs text-slate-500">With {thread.recipient_name}</p>
              <ul className="space-y-2">
                {(thread.messages ?? []).map((m) => (
                  <li key={m.id} className={`max-w-[85%] rounded-xl p-3 ${m.sender_role === "PARENT" ? "ml-auto bg-orange-50" : "bg-slate-100"}`}>
                    <p className="whitespace-pre-line text-slate-800">{m.body}</p>
                    <p className="mt-1 text-xs text-slate-500">{m.sender_role === "PARENT" ? "You" : thread.recipient_name} · {day(m.created_at, "d MMM, h:mm a")}</p>
                  </li>
                ))}
              </ul>
              <form onSubmit={send} className="space-y-2">
                <label className="block">Reply
                  <textarea value={body} maxLength={2000} rows={3} onChange={(e) => setBody(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" />
                </label>
                {failed && <p role="alert" className="text-red-600">{errorMessage(failed, "That did not send.")}</p>}
                <Button type="submit" disabled={!body.trim() || reply.isPending}>Send reply</Button>
              </form>
            </div>
          )}
        </Loaded>
      )}
    </DetailDrawer>
  );
}
