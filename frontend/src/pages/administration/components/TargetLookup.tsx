/** Find the record an override acts on. */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { governanceApi } from "@/api/governance";
import type { LookupHit } from "@/types/governance";
import { FIELD } from "./ui";

interface Props { kind: "receipts" | "sheets" | "students"; label: string; selected: LookupHit | null; onSelect: (hit: LookupHit | null) => void }

export function TargetLookup({ kind, label, selected, onSelect }: Props) {
  const [q, setQ] = React.useState("");
  const term = q.trim();
  const hits = useQuery({ queryKey: ["gov", "lookup", kind, term], queryFn: () => governanceApi.lookup(kind, term), enabled: !selected && term.length >= 2 });

  if (selected) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg bg-limestone-100 px-3 py-2 text-sm">
        <span>{selected.label}<span className="block text-xs text-ink-500">{selected.detail}</span></span>
        <button type="button" className="text-xs underline" onClick={() => onSelect(null)}>Change</button>
      </div>
    );
  }
  return (
    <div>
      <input aria-label={label} placeholder={label} maxLength={80} className={FIELD} value={q} onChange={(e) => setQ(e.target.value)} />
      {term.length >= 2 ? (
        <ul className="mt-1 max-h-40 overflow-y-auto text-sm">
          {(hits.data ?? []).map((hit) => (
            <li key={hit.id}>
              <button type="button" className="w-full rounded px-2 py-1 text-left hover:bg-limestone-100" onClick={() => { onSelect(hit); setQ(""); }}>
                {hit.label}<span className="block text-xs text-ink-500">{hit.detail}</span>
              </button>
            </li>
          ))}
          {hits.data && !hits.data.length ? <li className="px-2 py-1 text-ink-500">Nothing found</li> : null}
          {hits.isError ? <li className="px-2 py-1 text-red-600">Search failed</li> : null}
        </ul>
      ) : null}
    </div>
  );
}
