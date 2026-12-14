import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi } from "@/api/campus-hostel";
import { usePermission } from "@/auth/rbac/usePermission";
import { Button } from "@/components/ui/button";
import { errorMessage, formatMoney } from "@/components/institutions/CampusOsPrimitives";

/** The flat mess rate per day that rebates are priced at. Owner and admin set it; the warden sees it. */
export function MessRateBar({ iid }: { iid: number }) {
  const { role } = usePermission();
  const rate = useQuery({ queryKey: ["hostel", "mess-rate", iid], queryFn: () => hostelApi.messRate(iid) });
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const save = useMutation({
    mutationFn: () => hostelApi.setMessRate(iid, Number(draft)),
    onSuccess: () => { toast.success("Mess rate saved"); setEditing(false); void rate.refetch(); },
    onError: (cause) => toast.error(errorMessage(cause, "The rate could not be saved.")),
  });
  const current = rate.data?.mess_rate_per_day ?? null;
  const canSet = role === "superadmin" || role === "admin";
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-ink-900/10 bg-limestone-50 px-3 py-2 text-sm">
      <span className="text-ink-700">Mess rate per day: <strong className="tabular-nums">{current === null ? "not set" : formatMoney(current)}</strong></span>
      {current === null && <span className="text-xs text-amber-800">Rebates cannot be approved until it is set.</span>}
      {canSet && !editing && <Button size="sm" variant="outline" onClick={() => { setDraft(current === null ? "" : String(current)); setEditing(true); }}>{current === null ? "Set rate" : "Change rate"}</Button>}
      {canSet && editing && (
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (Number(draft) > 0) save.mutate(); }}>
          <input aria-label="Mess rate per day" type="number" min="0.01" step="0.01" className="campus-select w-28" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <Button size="sm" type="submit" disabled={!(Number(draft) > 0) || save.isPending}>Save</Button>
          <Button size="sm" type="button" variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
        </form>
      )}
    </div>
  );
}
