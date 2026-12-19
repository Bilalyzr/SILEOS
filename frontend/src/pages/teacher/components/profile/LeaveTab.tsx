/** Tab 2 — My Leave & Substitute Handover: balances, apply, history. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { ProgressBar } from "../courses/Fields";
import { fetchBalances, fetchLeave, fetchLeaveTypes, keys } from "./profile-api";
import { LeaveHistory } from "./LeaveHistory";
import { LeaveModal } from "./LeaveModal";

export function LeaveTab({ iid }: { iid: number }) {
  const [open, setOpen] = useState(false);
  const balances = useQuery({ queryKey: keys.balances(iid), queryFn: () => fetchBalances(iid) });
  const types = useQuery({ queryKey: keys.types(iid), queryFn: () => fetchLeaveTypes(iid) });
  const leave = useQuery({ queryKey: keys.leave(iid), queryFn: () => fetchLeave(iid) });
  if (balances.isLoading || leave.isLoading) return <CampusOsLoading label="Loading your leave" />;
  const failed = balances.isError ? balances : leave.isError ? leave : null;
  if (failed) return <CampusOsError message={errorMessage(failed.error, "Your leave could not be loaded.")} retry={() => void failed.refetch()} />;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <ul className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Leave balances">
          {(balances.data ?? []).map((b) => (
            <li key={b.type_id} className="rounded-xl border border-ink-900/10 bg-white p-4">
              <p className="text-sm font-medium text-ink-800">{b.name}</p>
              <p className="text-2xl font-semibold tabular-nums text-ink-900">{b.remaining}<span className="text-sm font-normal text-ink-500"> / {b.quota} days left</span></p>
              <ProgressBar pct={b.quota ? (b.used / b.quota) * 100 : 0} label={`${b.used} used`} />
            </li>
          ))}
        </ul>
        <Button type="button" onClick={() => setOpen(true)} disabled={!types.data?.length}>Apply Leave</Button>
      </div>
      <LeaveHistory iid={iid} leave={leave.data ?? []} />
      <LeaveModal iid={iid} open={open} types={types.data ?? []} onClose={() => setOpen(false)} />
    </div>
  );
}
