/** People who may collect the selected child at the gate. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import type { ParentChild } from "@/types/parent";
import { childKey } from "../context/ParentChildContext";
import { Loaded, useChildQuery } from "./parts";
import { PickupForm } from "./PickupForm";

export function AuthorizedPickupCard({ child }: { child: ParentChild }) {
  const client = useQueryClient();
  const query = useChildQuery(child, "pickup-persons", parentService.pickupPersons);
  const [adding, setAdding] = useState(false);
  const refresh = () => client.invalidateQueries({ queryKey: ["parent-child", childKey(child), "pickup-persons"] });
  const drop = useMutation({ mutationFn: (id: number) => parentService.removePickupPerson(child.student_id, id, child.institution_id), onSuccess: refresh });
  return (
    <section aria-label="Authorized Pickup Persons" className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
      <h2 className="font-semibold text-[#0F172A]">Authorized Pickup Persons · {child.name}</h2>
      {!child.can_approve_gate_pass && <p className="mt-1 text-amber-700">The campus has not allowed you to authorise who collects this child. Ask the campus office.</p>}
      {drop.isError && <p role="alert" className="text-red-600">{errorMessage(drop.error, "Could not deactivate.")}</p>}
      <Loaded query={query}>
        {(rows) => (
          <ul className="mt-2 divide-y divide-slate-100">
            {rows.length === 0 && <li className="py-2 text-slate-500">Nobody has been added.</li>}
            {rows.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{p.full_name} · {p.relation} · {p.phone}<span className="block text-xs text-slate-500">{p.id_proof_type.replace(/_/g, " ").toLowerCase()} ending {p.id_proof_last4}</span></span>
                <span className="flex items-center gap-2">
                  <StatusBadge status={p.status === "ACTIVE" ? "active" : "closed"} label={p.status.toLowerCase()} />
                  {p.status === "ACTIVE" && <Button size="sm" variant="outline" disabled={drop.isPending} onClick={() => drop.mutate(p.id)}>Deactivate</Button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
      {child.can_approve_gate_pass && <Button className="mt-2" onClick={() => setAdding(true)}>Add person</Button>}
      <PickupForm child={child} open={adding} onClose={() => setAdding(false)} onSaved={refresh} />
    </section>
  );
}
