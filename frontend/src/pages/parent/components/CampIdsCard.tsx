/** Camp IDs a parent may manage: create one for a child, or issue a child a new password. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { institutionApi } from "@/api/institutions";
import { CampAccountDialog } from "@/components/institutions/CampAccountDialog";
import { CampStudentsPanel } from "@/components/institutions/CampStudentsPanel";
import { Button } from "@/components/ui/button";

export function CampIdsCard() {
  const client = useQueryClient();
  const campuses = useQuery({ queryKey: ["parent-campuses"], queryFn: institutionApi.list });
  const [creating, setCreating] = useState<number | null>(null);
  const [made, setMade] = useState(0);
  const mine = (Array.isArray(campuses.data) ? campuses.data : []).filter((c) => c.role === "parent");
  if (campuses.isError) return <p role="alert" className="text-sm text-red-600">Camp IDs could not be loaded.</p>;
  return (
    <>
      {mine.map((c) => (
        <section key={c.id} aria-label={`Camp IDs at ${c.name}`} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-[#0F172A]">Camp IDs · {c.name}</h2>
            <Button variant="outline" onClick={() => setCreating(c.id)}>Create a Camp ID</Button>
          </div>
          <CampStudentsPanel key={made} id={c.id} />
        </section>
      ))}
      {creating !== null && (
        <CampAccountDialog institutionId={creating} actorRole="parent" close={() => setCreating(null)}
          changed={async () => { setMade((n) => n + 1); await client.invalidateQueries({ queryKey: ["parent-children"] }); }} />
      )}
    </>
  );
}
