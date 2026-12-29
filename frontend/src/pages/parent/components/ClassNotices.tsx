/** What the child's class teachers posted, under the campus circulars. Read only. */
import { useState } from "react";
import { parentService } from "@/api/parent";
import type { ParentChild } from "@/types/parent";
import { day, Loaded, useChildQuery } from "./parts";

export function ClassNotices({ child }: { child: ParentChild }) {
  const query = useChildQuery(child, "class-notices", parentService.classNotices);
  const [openId, setOpenId] = useState<number | null>(null);
  return (
    <section aria-label="From class teachers" className="space-y-2 pt-2">
      <h3 className="text-sm font-semibold text-[#0F172A]">From class teachers</h3>
      <Loaded query={query}>
        {(rows) => (
          <ul className="space-y-2">
            {rows.length === 0 && <li className="text-sm text-slate-500">No class notices yet.</li>}
            {rows.map((n) => (
              <li key={n.id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
                <button type="button" aria-expanded={openId === n.id} onClick={() => setOpenId(openId === n.id ? null : n.id)} className="w-full text-left">
                  <span className="font-semibold text-[#0F172A]">{n.title}</span>
                  <span className="mt-1 block text-xs text-slate-500">{day(n.published_at)}{n.priority !== "NORMAL" ? ` · ${n.priority.toLowerCase()}` : ""}</span>
                </button>
                {openId === n.id && (
                  <p className="mt-2 whitespace-pre-line">
                    {n.body}
                    {n.attachment_url && <> <a className="underline" href={n.attachment_url} target="_blank" rel="noreferrer">Open attachment</a></>}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </section>
  );
}
