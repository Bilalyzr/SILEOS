/** Conversations parents started with this account (the office shares the Admin inbox). */
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parentDeskService } from "@/api/parent-desk";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "");

function Conversation({ iid, id }: { iid: number; id: number }) {
  const client = useQueryClient();
  const key = ["desk-thread", iid, id];
  const query = useQuery({ queryKey: key, queryFn: () => parentDeskService.thread(iid, id) });
  const [body, setBody] = useState("");
  const send = useMutation({
    mutationFn: () => parentDeskService.reply(iid, id, body.trim()),
    onSuccess: (thread) => {
      client.setQueryData(key, thread);
      void client.invalidateQueries({ queryKey: ["desk-threads", iid] });
      setBody("");
    },
  });
  if (query.isError) return <CampusOsError message="Could not open the conversation." retry={() => void query.refetch()} />;
  if (!query.data) return <CampusOsLoading label="Opening" />;
  const submit = (e: FormEvent) => { e.preventDefault(); send.mutate(); };
  return (
    <div className="space-y-3 text-sm text-slate-700">
      <ul className="space-y-2">
        {(query.data.messages ?? []).map((m) => (
          <li key={m.id} className={`rounded-xl border border-slate-200 p-3 ${m.sender_role === "PARENT" ? "bg-white" : "bg-slate-50"}`}>
            <p className="text-xs text-slate-500">{m.sender_role === "PARENT" ? query.data.parent_name : "Campus"} · {when(m.created_at)}</p>
            <p className="whitespace-pre-line">{m.body}</p>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="space-y-2">
        <textarea aria-label="Reply" required maxLength={2000} rows={3} value={body} onChange={(e) => setBody(e.target.value)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2" />
        {send.isError && <p role="alert" className="text-red-600">{errorMessage(send.error, "Could not send the reply.")}</p>}
        <div className="flex justify-end"><Button type="submit" disabled={send.isPending || !body.trim()}>Send reply</Button></div>
      </form>
    </div>
  );
}

export function DeskMessages({ iid }: { iid: number }) {
  const query = useQuery({ queryKey: ["desk-threads", iid], queryFn: () => parentDeskService.threads(iid), refetchInterval: 60_000 });
  const [open, setOpen] = useState<number | null>(null);
  if (query.isError) return <CampusOsError message="Could not load parent messages." retry={() => void query.refetch()} />;
  if (!query.data) return <CampusOsLoading label="Loading messages" />;
  const current = query.data.find((t) => t.id === open);
  return (
    <>
      {query.data.length === 0 && <p className="text-sm text-slate-500">No parent has written to you yet.</p>}
      <ul className="space-y-2">
        {query.data.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => setOpen(t.id)} className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left text-sm hover:border-[#EA580C]">
              <span className="flex items-center justify-between gap-2 font-semibold text-[#0F172A]">
                <span className="min-w-0 truncate">{t.subject}</span>
                <StatusBadge status={t.status === "OPEN" ? "pending" : "closed"} label={t.status.toLowerCase()} />
              </span>
              <span className="text-xs text-slate-500">{t.parent_name} about {t.student_name} · {when(t.last_message_at)}</span>
            </button>
          </li>
        ))}
      </ul>
      <DetailDrawer open={open !== null} title={current?.subject ?? "Conversation"} onClose={() => setOpen(null)}>
        {open !== null && <Conversation iid={iid} id={open} />}
      </DetailDrawer>
    </>
  );
}
