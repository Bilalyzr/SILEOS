/** Announcements feed from GET /pilot/announcements with an unread filter and mark-read via POST .../read. */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle, Megaphone } from "lucide-react";
import { api } from "@/api/axios";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { Button } from "@/components/ui/button";
import { EmptyState, fmtDate, QueryBoundary } from "../academics/student-ui";
import { NoticeAttachment } from "./NoticeAttachment";

export interface Announcement {
  id: number;
  title: string;
  body: string;
  audience: string;
  batch_name: string | null;
  created_at: string;
  read_at: string | null;
  priority?: string;
  attachment_url?: string | null;
}

type Filter = "all" | "unread" | "read";
const FILTERS: [Filter, string][] = [["all", "All"], ["unread", "Unread"], ["read", "Read"]];

/** Unread first, then newest first (the API has no pin flag, so unread is what stays on top). */
export function orderNotices(rows: readonly Announcement[], filter: Filter): Announcement[] {
  return rows
    .filter((n) => (filter === "unread" ? !n.read_at : filter === "read" ? !!n.read_at : true))
    .sort((a, b) => Number(!!a.read_at) - Number(!!b.read_at) || b.created_at.localeCompare(a.created_at));
}

export function NoticesTab({ institutionId }: { institutionId: number }) {
  const client = useQueryClient();
  const [filter, setFilter] = React.useState<Filter>("all");
  const [open, setOpen] = React.useState<Announcement | null>(null);
  const key = ["student-announcements", institutionId];
  const query = useQuery({
    queryKey: key,
    queryFn: () => api.get<Announcement[]>(`/institutions/${institutionId}/pilot/announcements`).then((r) => (Array.isArray(r.data) ? r.data : [])),
  });
  const markRead = useMutation({
    mutationFn: (id: number) => api.post<Announcement>(`/institutions/${institutionId}/pilot/announcements/${id}/read`).then((r) => r.data),
    onSuccess: (updated) => {
      client.setQueryData<Announcement[]>(key, (old) => (old ?? []).map((n) => (n.id === updated?.id ? { ...n, read_at: updated.read_at ?? new Date().toISOString() } : n)));
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const all = React.useMemo(() => query.data ?? [], [query.data]);
  const rows = React.useMemo(() => orderNotices(all, filter), [all, filter]);
  const unread = all.filter((n) => !n.read_at).length;
  const show = (n: Announcement) => {
    setOpen(n);
    if (!n.read_at && !markRead.isPending) markRead.mutate(n.id);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Notice filter">
        {FILTERS.map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={filter === value} onClick={() => setFilter(value)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${filter === value ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-900/5"}`}>
            {label}{value === "unread" ? ` (${unread})` : ""}
          </button>
        ))}
      </div>
      {markRead.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(markRead.error, "Could not mark the notice as read.")}</p> : null}
      <QueryBoundary query={query} label="campus notices">
        {rows.length === 0 ? (
          <EmptyState icon={<Megaphone size={48} />} text={filter === "unread" ? "You are all caught up." : "No announcements from your campus yet."} />
        ) : (
          <ul className="divide-y divide-ink-900/10 overflow-hidden rounded-lg border border-ink-900/10 bg-white">
            {rows.map((n) => (
              <li key={n.id} className="flex items-start gap-3 p-4">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-blue-600"}`} aria-hidden="true" />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => show(n)}>
                  <p className={`truncate ${n.read_at ? "text-ink-600" : "font-semibold text-ink-900"}`}>
                    {n.priority && n.priority !== "NORMAL" ? <span className={`mr-2 rounded-full px-2 py-0.5 text-xs font-medium ${n.priority === "URGENT" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"}`}>{n.priority.toLowerCase()}</span> : null}
                    {n.title}
                  </p>
                  <p className="line-clamp-2 text-sm text-ink-500">{n.body}</p>
                  <p className="mt-1 text-xs text-ink-400">{fmtDate(n.created_at)} · {n.batch_name ? n.batch_name : "Whole campus"}</p>
                </button>
                {n.read_at ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-600"><CheckCircle size={14} /> Read</span>
                ) : (
                  <Button type="button" size="sm" variant="outline" disabled={markRead.isPending} onClick={() => markRead.mutate(n.id)} aria-label={`Mark ${n.title} as read`}>
                    <Bell size={14} className="mr-1" /> Mark read
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
      <DetailDrawer open={!!open} title={open?.title || "Notice"} onClose={() => setOpen(null)}>
        {open && (
          <div className="space-y-3">
            <p className="text-xs text-ink-500">{fmtDate(open.created_at, "PPp")} · {open.batch_name ? open.batch_name : "Whole campus"}</p>
            <p className="whitespace-pre-wrap text-sm text-ink-800">{open.body}</p>
            <NoticeAttachment institutionId={institutionId} value={open.attachment_url} />
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
