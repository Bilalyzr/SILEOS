/** Digital / Printable Bus Pass (T3): clean pass card — Pass ID, rider name
 * & ID, route code, boarding stop, pickup time, shift, valid term and the
 * pass QR code (deterministic checker pattern from the pass number). */
import { useRef } from "react";
import { ExportButtons } from "@/lib/documents/ExportButtons";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import type { RiderAllocation } from "@/services/transportService";

/** 21×21 deterministic pseudo-QR derived from the pass number (visual pass
 * code; the canonical code is the printed pass_number string itself). */
function qrCells(seed: string): boolean[][] {
  let h = 2166136261;
  for (const ch of seed) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const cells: boolean[][] = [];
  for (let y = 0; y < 21; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < 21; x++) {
      h = Math.imul(h ^ (y * 21 + x + 1), 2654435761) >>> 0;
      const corner =
        (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13)
          ? (x % 6 === 0 || y % 6 === 0 || (x > 1 && x < 5 && y > 1 && y < 5))
          : false;
      row.push(corner || ((h >>> 7) & 1) === 1);
    }
    cells.push(row);
  }
  return cells;
}

export function BusPassModal({
  rider,
  onClose,
}: {
  rider: RiderAllocation | null;
  onClose: () => void;
}) {
  const printed = useRef<HTMLDivElement>(null);
  if (!rider) return null;
  const cells = qrCells(rider.pass_number);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4 print:bg-white" role="dialog" aria-modal>
      <div ref={printed} className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: "1px solid #e4e7ec" }}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Campus OS · Bus pass</p>
            <h3 className="text-lg font-semibold text-ink-strong">{rider.pass_number}</h3>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1.5 text-ink-600 hover:bg-ink-900/5 print:hidden">
            <X size={16} />
          </button>
        </div>

        <div className="mt-4 flex items-start gap-4">
          <div className="flex-1 space-y-2 text-sm">
            <PassField label="Rider" value={rider.student_name} strong />
            <PassField label="Rider ID" value={`M-${rider.member_id}`} />
            <PassField label="Route" value={`${rider.route_code || ""} ${rider.route_name ?? ""}`.trim() || "—"} />
            <PassField label="Boarding stop" value={rider.stop_name ?? "—"} />
            <PassField label="Pickup" value={rider.pickup_time || "—"} />
            <PassField label="Shift" value={rider.shift} />
            <PassField
              label="Valid term"
              value={`${rider.started_on}${rider.valid_to ? ` → ${rider.valid_to}` : " onwards"}`}
            />
          </div>
          <div
            className="grid shrink-0 rounded-lg p-2"
            style={{ gridTemplateColumns: "repeat(21, 4px)", background: "#fff", border: "1px solid #e4e7ec" }}
            aria-label={`Pass QR code ${rider.pass_number}`}
            role="img"
          >
            {cells.flatMap((row, y) =>
              row.map((on, x) => (
                <span key={`${x}-${y}`} style={{ width: 4, height: 4, background: on ? "#111827" : "transparent" }} />
              )),
            )}
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2 print:hidden">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          <ExportButtons contentRef={printed} docCode="TRN" documentTitle="Bus Pass"
            sourceEntityType="passNumber" sourceEntityId={rider.pass_number} />
        </div>
      </div>
    </div>
  );
}

function PassField({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <p className="text-xs text-ink-500">
      {label}
      <span className={`block ${strong ? "text-base font-semibold text-ink-strong" : "text-sm font-medium text-ink-800"}`}>
        {value}
      </span>
    </p>
  );
}
