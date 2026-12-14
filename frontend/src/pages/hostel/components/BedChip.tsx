import type { HostelBed } from "@/api/campus-hostel";
import { BED_CLASS, BED_LABEL } from "../hostel-helpers";

/** One bed as a small colour-coded chip: code plus state, readable without colour. */
export function BedChip({ bed, occupant }: { bed: HostelBed; occupant?: string | null }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${BED_CLASS[bed.status]}`}
      title={occupant ? `${bed.bed_code}: ${occupant}` : `${bed.bed_code}: ${BED_LABEL[bed.status]}`}
      data-bed-status={bed.status}
    >
      {bed.bed_code}
      <span className="sr-only">{BED_LABEL[bed.status]}</span>
      <span aria-hidden="true" className="text-[10px] uppercase tracking-wide opacity-70">
        {bed.status === "available" ? "free" : bed.status === "occupied" ? "taken" : bed.status === "maintenance" ? "fix" : "held"}
      </span>
    </span>
  );
}

export function BedLegend() {
  const statuses: HostelBed["status"][] = ["available", "occupied", "reserved", "maintenance"];
  return (
    <ul className="flex flex-wrap items-center gap-2 text-xs text-ink-600" aria-label="Bed colours">
      {statuses.map((status) => (
        <li key={status} className="flex items-center gap-1">
          <span className={`inline-block h-3 w-3 rounded-sm border ${BED_CLASS[status]}`} aria-hidden="true" />
          {BED_LABEL[status]}
        </li>
      ))}
    </ul>
  );
}
