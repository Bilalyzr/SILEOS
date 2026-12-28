/** Conversations about this child with their own teachers and desks. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import type { ParentChild } from "@/types/parent";
import { day, Loaded, Note } from "./parts";
import { NewInquiry } from "./NewInquiry";
import { ThreadDrawer } from "./ThreadDrawer";

export function MessagesTab({ child }: { child: ParentChild }) {
  const query = useQuery({ queryKey: ["parent-threads"], queryFn: parentService.threads, refetchInterval: 60_000 });
  const [openId, setOpenId] = useState<number | null>(null);
  const [writing, setWriting] = useState(false);
  return (
    <div className="space-y-3">
      <Button onClick={() => setWriting(true)}>New Inquiry</Button>
      <Loaded query={query}>
        {(all) => {
          const rows = all.filter((t) => t.student_id === child.student_id);
          if (rows.length === 0) return <Note>No messages about {child.name} yet.</Note>;
          return (
            <ul className="space-y-2">
              {rows.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => setOpenId(t.id)} className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#EA580C]">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A]">{t.subject}</span>
                      <span className="flex items-center gap-2">
                        {!!t.unread && <span className="rounded-full bg-[#EA580C] px-2 py-0.5 text-xs font-bold text-white">{t.unread} unread</span>}
                        <StatusBadge status={t.status === "OPEN" ? "open" : "done"} label={t.status === "OPEN" ? "Open" : "Resolved"} />
                      </span>
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">{t.recipient_name} · {day(t.last_message_at, "d MMM, h:mm a")}</span>
                  </button>
                </li>
              ))}
            </ul>
          );
        }}
      </Loaded>
      <ThreadDrawer threadId={openId} onClose={() => setOpenId(null)} />
      <NewInquiry child={child} open={writing} onClose={() => setWriting(false)} />
    </div>
  );
}
