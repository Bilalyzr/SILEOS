/** Every linked child, with the class mentor and a way into their dashboard. */
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ParentChild } from "@/types/parent";
import { childKey } from "../context/ParentChildContext";
import { initials } from "./parts";

export function LinkedChildrenCard({ linked, onView }: { linked: ParentChild[]; onView: (key: string) => void }) {
  const navigate = useNavigate();
  return (
    <section aria-label="Linked children" className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="font-semibold text-[#0F172A]">Linked children</h2>
      {linked.length === 0 && <p className="mt-2 text-sm text-slate-500">No student is linked to your account yet.</p>}
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {linked.map((c) => (
          <li key={childKey(c)} className="rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
            <p className="flex items-center gap-2 font-semibold text-[#0F172A]">
              <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-xs text-slate-600">{initials(c.name)}</span>
              {c.name}
            </p>
            <p className="text-xs text-slate-500">Roll No {c.roll_no || "not assigned"} · {[c.program, c.batches.join(", ")].filter(Boolean).join(" · ") || "No batch yet"}</p>
            <p className="mt-1">Blood group: {c.blood_group || "Not recorded"}</p>
            {(c.other_guardians ?? []).map((g) => (
              <p key={`${g.name}-${g.phone}`} className="mt-1">
                Also linked: {g.name} ({g.relation.toLowerCase()}){g.phone && <> · <a className="underline" href={`tel:${g.phone}`}>{g.phone}</a></>}
              </p>
            ))}
            <p className="mt-1">Class Mentor: {c.mentor ? <>{c.mentor.name} · <a className="underline" href={`mailto:${c.mentor.email}`}>Email</a></> : "Not assigned"}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {c.hosteller && <Badge variant="neutral">Hostel</Badge>}
              {c.rides_bus && <Badge variant="neutral">Transport</Badge>}
              <Button size="sm" variant="outline" className="ml-auto" disabled={c.suspended}
                onClick={() => { onView(childKey(c)); navigate(`/parent/dashboard?child=${childKey(c)}`); }}>View Child Dashboard</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
