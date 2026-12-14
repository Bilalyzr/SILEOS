import { useState } from "react";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { CampusOsError, CampusOsLoading, formatDate } from "@/components/institutions/CampusOsPrimitives";
import { useBlocks, useHeadcount, useRefreshHostel } from "../hostel-queries";
import { MEALS } from "../mess-helpers";
import { GuestMealModal } from "./GuestMealModal";
import { MealCard } from "./MealCard";

/** Tab 1: today's plates per meal, from the server's headcount (gate-pass check-outs and guests included). */
export function HeadcountTab({ iid }: { iid: number }) {
  const [blockId, setBlockId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const blocks = useBlocks(iid);
  const count = useHeadcount(iid, blockId);
  const refresh = useRefreshHostel(iid);
  const hc = count.data;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="campus-form max-w-xs">Block
          <select className="campus-select" value={blockId ?? ""} onChange={(e) => setBlockId(Number(e.target.value) || null)}>
            <option value="">All my blocks</option>
            {(blocks.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <PermissionGate permission="hostel.mess.manage"><Button onClick={() => setAdding(true)}>Add guest meal</Button></PermissionGate>
      </div>
      {count.isLoading && <CampusOsLoading label="Counting plates" />}
      {count.isError && <CampusOsError message="The headcount could not be loaded." retry={() => void count.refetch()} />}
      {hc && (
        <>
          <p className="text-sm text-ink-600">
            {formatDate(hc.day)}. <strong>Net plates to cook</strong> = active residents − no meal plan − out on a gate pass + guest meals. Residents without a plan are not fed by the mess.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{MEALS.map((m) => <MealCard key={m} meal={m} headcount={hc} />)}</div>
        </>
      )}
      {adding && <GuestMealModal iid={iid} blocks={(blocks.data ?? []).filter((b) => b.active)} open onClose={() => setAdding(false)} onSaved={() => { setAdding(false); refresh(); }} />}
    </div>
  );
}
