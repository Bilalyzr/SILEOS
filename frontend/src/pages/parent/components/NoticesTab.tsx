/** Circulars for the child: category filter, unacknowledged toggle, and the full text in a drawer. */
import { useState } from "react";
import { parentService } from "@/api/parent";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { ParentChild, ParentNotice } from "@/types/parent";
import { day, Loaded, Note, useChildQuery } from "./parts";
import { NoticeDrawer } from "./NoticeDrawer";
import { ClassNotices } from "./ClassNotices";

const CATEGORIES = ["All", "Urgent", "Academic", "Exam", "Finance", "Hostel", "Transport", "General"];

export function NoticesTab({ child }: { child: ParentChild }) {
  const query = useChildQuery(child, "notices", parentService.notices);
  const [category, setCategory] = useState("All");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  return (
    <Loaded query={query}>
      {(rows) => {
        const shown = rows.filter((n) => (category === "All" || (category === "Urgent" ? n.priority === "URGENT" : n.category === category.toUpperCase())) && (!pendingOnly || !n.acknowledged_at));
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORIES.map((c) => (
                <button key={c} type="button" aria-pressed={c === category} onClick={() => setCategory(c)}
                  className="rounded-full border border-slate-200 px-3 py-1 text-sm aria-pressed:bg-[#0F172A] aria-pressed:text-white">{c}</button>
              ))}
              <label className="ml-auto flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} /> Unacknowledged only
              </label>
            </div>
            {shown.length === 0 && <Note>No circulars to show.</Note>}
            <ul className="space-y-2">
              {shown.map((n: ParentNotice) => (
                <li key={n.id}>
                  <button type="button" onClick={() => setOpenId(n.id)} className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#EA580C]">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A]">{n.title}</span>
                      {n.acknowledged_at ? <StatusBadge status="done" label="Acknowledged" /> : <StatusBadge status="pending" label="Unread" />}
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">{n.category.toLowerCase()} · {day(n.published_at)}{n.priority !== "NORMAL" ? ` · ${n.priority.toLowerCase()}` : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
            <ClassNotices child={child} />
            <NoticeDrawer child={child} notice={rows.find((n) => n.id === openId) ?? null} onClose={() => setOpenId(null)} />
          </div>
        );
      }}
    </Loaded>
  );
}
