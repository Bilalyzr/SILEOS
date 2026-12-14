import { useState } from "react";
import type { HostelResident } from "@/api/campus-hostel";

/** Pick a current resident: a small filter box over a select. */
export function ResidentPicker({ residents, value, onChange, label = "Resident" }: { residents: readonly HostelResident[]; value: number | null; onChange: (memberId: number | null) => void; label?: string }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = residents.filter((r) => r.member_id === value || !q || `${r.name ?? ""} ${r.block_name} ${r.room_number}`.toLowerCase().includes(q));
  return (
    <div className="campus-form">
      <label>
        {label}
        <input className="campus-select" type="search" placeholder="Search by name or room…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${label.toLowerCase()}`} />
      </label>
      <select className="campus-select" aria-label={label} value={value ?? ""} onChange={(e) => onChange(Number(e.target.value) || null)}>
        <option value="">{residents.length ? "Choose a resident" : "No residents yet"}</option>
        {shown.map((r) => <option key={r.member_id} value={r.member_id}>{r.name ?? "Resident"} — {r.block_name} · {r.room_number} · {r.bed_code ?? "no bed"}</option>)}
      </select>
    </div>
  );
}
