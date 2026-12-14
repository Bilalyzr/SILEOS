import type { HostelBlock } from "@/api/campus-hostel";
import { blockTitle } from "../hostel-helpers";

/** One tab per block, e.g. "Block A · Boys". */
export function BlockTabs({ blocks, activeId, onSelect }: { blocks: readonly HostelBlock[]; activeId: number | null; onSelect: (id: number) => void }) {
  return (
    <div role="tablist" aria-label="Hostel blocks" className="flex flex-wrap gap-2 border-b border-ink-900/10 pb-2">
      {blocks.map((block) => {
        const active = block.id === activeId;
        return (
          <button
            key={block.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onSelect(block.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${active ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-900/5"} ${block.active ? "" : "opacity-60"}`}
          >
            {blockTitle(block)}
            {block.active ? "" : " (closed)"}
          </button>
        );
      })}
    </div>
  );
}
