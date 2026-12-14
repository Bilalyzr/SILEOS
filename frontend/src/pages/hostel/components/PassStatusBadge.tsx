import type { HostelPass } from "@/api/campus-hostel";
import { StatusBadge } from "@/components/shared/StatusBadge";

const PILL = "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide";

/** OVERDUE is rose and shouted; a pass closed after its deadline says so; everything else uses the shared badge. */
export function PassStatusBadge({ pass }: { pass: HostelPass }) {
  if (pass.status === "overdue") return <span className={`${PILL} border-rose-300 bg-rose-50 text-rose-700`}>Overdue</span>;
  if (pass.status === "checked_in" && pass.returned_late) return <span className={`${PILL} border-amber-300 bg-amber-50 text-amber-800`}>Returned late</span>;
  const label = pass.status === "checked_out" ? "Out" : pass.status === "checked_in" ? "Checked in" : pass.status === "approved" ? "Ready to leave" : undefined;
  return <StatusBadge status={pass.status === "checked_in" ? "approved" : pass.status} label={label} />;
}
