/** Who is linked to which student, how to reach them, who they authorised for pickup, and what they may do. */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parentDeskService, type GuardianFlags, type GuardianLink } from "@/api/parent-desk";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";

const RIGHTS: [keyof Omit<GuardianFlags, "relation">, string][] = [
  ["is_primary_contact", "Primary contact"],
  ["can_approve_gate_pass", "May approve gate passes and pickup people"],
  ["can_pay_fees", "May pay fees"],
];

function Card({ iid, link }: { iid: number; link: GuardianLink }) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (change: Partial<GuardianFlags>) => parentDeskService.saveLink(iid, { ...link, ...change }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["desk-links", iid] }),
  });
  const name = `${link.parent_name} for ${link.student_name}`;
  return (
    <li className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
      <p className="font-semibold text-[#0F172A]">{link.student_name} <span className="font-normal text-slate-500">· {link.parent_name}</span></p>
      <p className="text-xs text-slate-500">{[link.parent_phone || "No phone saved", link.parent_email].filter(Boolean).join(" · ")}</p>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2">Relation
          <select aria-label={`Relation of ${name}`} value={link.relation} disabled={save.isPending}
            onChange={(e) => save.mutate({ relation: e.target.value as GuardianFlags["relation"] })} className="rounded-lg border border-slate-200 bg-white px-2 py-1">
            <option value="FATHER">Father</option>
            <option value="MOTHER">Mother</option>
            <option value="GUARDIAN">Guardian</option>
          </select>
        </label>
        {RIGHTS.map(([key, label]) => (
          <label key={key} className="flex items-center gap-2">
            <input type="checkbox" aria-label={`${label}: ${name}`} checked={link[key]} disabled={save.isPending} onChange={(e) => save.mutate({ [key]: e.target.checked })} />
            {label}
          </label>
        ))}
      </div>
      {link.pickup_persons.length > 0 && (
        <p className="text-xs">
          <span className="font-medium">Authorised pickup: </span>
          {link.pickup_persons.map((p) => `${p.full_name} (${p.relation}, ${p.phone}, ${p.id_proof_type.replace(/_/g, " ").toLowerCase()} ••${p.id_proof_last4})`).join("; ")}
        </p>
      )}
      {save.isError && <p role="alert" className="text-red-600">{errorMessage(save.error, "Could not save.")}</p>}
    </li>
  );
}

export function DeskGuardians({ iid }: { iid: number }) {
  const query = useQuery({ queryKey: ["desk-links", iid], queryFn: () => parentDeskService.links(iid) });
  const [find, setFind] = useState("");
  if (query.isError) return <CampusOsError message="Could not load guardians." retry={() => void query.refetch()} />;
  if (!query.data) return <CampusOsLoading label="Loading guardians" />;
  const q = find.trim().toLowerCase();
  const rows = query.data.filter((l) => !q || `${l.student_name} ${l.parent_name}`.toLowerCase().includes(q));
  return (
    <div className="space-y-3">
      <input type="search" aria-label="Find a student or guardian" placeholder="Find a student or guardian" value={find} onChange={(e) => setFind(e.target.value)}
        className="w-full max-w-sm rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
      {rows.length === 0 && <p className="text-sm text-slate-500">No guardian links found. Link parents to students in People first.</p>}
      <ul className="space-y-2">
        {rows.slice(0, 50).map((l) => <Card key={`${l.parent_member_id}-${l.student_member_id}`} iid={iid} link={l} />)}
      </ul>
      {rows.length > 50 && <p className="text-xs text-slate-500">Showing 50 of {rows.length}. Search to narrow the list.</p>}
    </div>
  );
}
