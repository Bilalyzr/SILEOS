import { useRef } from "react";
import { ExportButtons } from "@/lib/documents/ExportButtons";
import { useQuery } from "@tanstack/react-query";
import { hostelApi, type HostelPass } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { CampusOsError, CampusOsLoading, formatDate, formatTime } from "@/components/institutions/CampusOsPrimitives";
import { KIND_LABEL } from "../pass-helpers";

const PRINT_ONLY_THE_SLIP = "@media print { body * { visibility: hidden } #pass-slip, #pass-slip * { visibility: visible } #pass-slip { position: fixed; inset: 0; margin: 0 auto; max-width: 480px } }";
const when = (iso: string) => `${formatDate(iso)} ${formatTime(iso)}`;

/** Printable slip: pass code, student, room, approved window, guardian phone and a QR of the pass code. */
export function PassSlipModal({ iid, pass, onClose }: { iid: number; pass: HostelPass | null; onClose: () => void }) {
  const slip = useQuery({ queryKey: ["hostel", "slip", iid, pass?.id], queryFn: () => hostelApi.passSlip(iid, pass!.id), enabled: !!pass });
  const s = slip.data;
  const printed = useRef<HTMLDivElement>(null);
  return (
    <GlassDialog open={!!pass} onOpenChange={(o) => !o && onClose()} title="Gate pass slip">
      {slip.isLoading && <CampusOsLoading label="Preparing slip" />}
      {slip.isError && <CampusOsError message="The slip could not be prepared." retry={() => void slip.refetch()} />}
      {s && (
        <>
          <style>{PRINT_ONLY_THE_SLIP}</style>
          <div id="pass-slip" ref={printed} className="space-y-3 rounded-lg border border-ink-900/20 bg-white p-4 text-ink-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-ink-500">{s.institution_name} · hostel gate pass</p>
                <p className="font-mono text-lg font-semibold">{s.pass_code}</p>
                <p className="text-sm">{KIND_LABEL[s.kind]}{s.status === "overdue" ? " · OVERDUE" : ""}</p>
              </div>
              <img src={s.qr} alt={`QR code for ${s.pass_code}`} className="h-28 w-28" />
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-xs text-ink-500">Student</dt><dd>{s.student_name}</dd></div>
              <div><dt className="text-xs text-ink-500">Room</dt><dd>{s.block_name} · {s.room_number}{s.bed_code ? ` · ${s.bed_code}` : ""}</dd></div>
              <div><dt className="text-xs text-ink-500">Approved to leave</dt><dd>{when(s.leaves_at)}</dd></div>
              <div><dt className="text-xs text-ink-500">Must be back by</dt><dd>{when(s.returns_at)}</dd></div>
              <div><dt className="text-xs text-ink-500">Destination</dt><dd>{s.destination || "—"}</dd></div>
              <div><dt className="text-xs text-ink-500">Guardian</dt><dd>{s.guardian_name ? `${s.guardian_name} · ${s.guardian_phone || "no phone"}` : "Not on file"}</dd></div>
            </dl>
            <p className="text-xs text-ink-500">Show this slip at the gate. The gate records the actual time out and in.</p>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <ExportButtons contentRef={printed} label="Print slip" docCode="HST" documentTitle="Hostel Gate Pass"
              sourceEntityType="passCode" sourceEntityId={s.pass_code} />
          </div>
        </>
      )}
    </GlassDialog>
  );
}
