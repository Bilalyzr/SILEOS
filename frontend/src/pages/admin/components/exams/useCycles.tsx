import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { campusAcademics } from "@/api/campus-admin-academics";
import { NativeSelect } from "../shared/kit";

/** The campus's exam cycles and the one currently chosen (newest first by default). */
export function useCycles(institutionId: number) {
  const query = useQuery({ queryKey: ["desk-cycles", institutionId], queryFn: () => campusAcademics.cycles(institutionId) });
  const [picked, setPicked] = React.useState("");
  const cycles = query.data ?? [];
  const current = cycles.find((c) => String(c.id) === picked) ?? cycles[0] ?? null;
  return { query, cycles, current, setPicked };
}

export function CycleSelect({ cycles, current, onPick }: { cycles: readonly { id: number; name: string; status: string }[]; current: { id: number } | null; onPick: (id: string) => void }) {
  return (
    <div className="w-72">
      <NativeSelect value={current ? String(current.id) : ""} onChange={onPick} options={cycles.map((c) => ({ value: String(c.id), label: `${c.name} · ${c.status.replace("_", " ").toLowerCase()}` }))} placeholder={cycles.length ? undefined : "No exam cycle yet"} />
    </div>
  );
}
