/** The digital bus pass, printable. */
import type { ParentChild, TransportView } from "@/types/parent";
import { PrintDialog } from "./PrintDialog";
import { day } from "./parts";

export function BusPass({ child, data, open, onClose }: { child: ParentChild; data: TransportView; open: boolean; onClose: () => void }) {
  return (
    <PrintDialog open={open} title="Digital Bus Pass" docCode="TRN" onClose={onClose}>
      <div className="rounded-2xl border-2 border-[#0F172A] p-4 text-sm text-slate-900">
        <p className="text-xs uppercase tracking-wider text-slate-500">{child.institution_name} · Bus pass</p>
        <p className="text-2xl font-bold tabular-nums">{data.pass?.pass_number || "Number not issued"}</p>
        <p className="mt-2 font-semibold">{child.name} · Roll No {child.roll_no || "not assigned"}</p>
        <p>{[data.pass?.route_code, data.route?.name].filter(Boolean).join(" · ")}</p>
        <p>Boarding stop: {data.stop?.name ?? "—"}</p>
        <p className="tabular-nums">Valid to: {data.pass?.valid_to ? day(data.pass.valid_to) : "No end date"}</p>
      </div>
    </PrintDialog>
  );
}
