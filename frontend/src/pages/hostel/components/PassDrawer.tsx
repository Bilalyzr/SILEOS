import type { HostelPass, HostelResident } from "@/api/campus-hostel";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { formatDate, formatTime } from "@/components/institutions/CampusOsPrimitives";
import { KIND_LABEL } from "../pass-helpers";
import { PassActions } from "./PassActions";
import { PassDecision } from "./PassDecision";
import { PassStatusBadge } from "./PassStatusBadge";

const when = (iso: string | null) => (iso ? `${formatDate(iso)} ${formatTime(iso)}` : "—");
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div><dt className="text-xs uppercase tracking-wide text-ink-500">{label}</dt><dd className="text-sm text-ink-900">{children}</dd></div>
);

/** One pass in full: who, why, when, guardian, and the decision or gate controls that apply next. */
export function PassDrawer({ iid, pass, resident, onClose, onChanged }: { iid: number; pass: HostelPass | null; resident: HostelResident | undefined; onClose: () => void; onChanged: () => void }) {
  const guardian = resident?.guardians[0];
  return (
    <DetailDrawer open={!!pass} onClose={onClose} title={pass ? `${pass.student_name ?? "Student"} · ${KIND_LABEL[pass.kind]}` : ""}>
      {pass && (
        <div className="space-y-4">
          <PassStatusBadge pass={pass} />
          <dl className="grid grid-cols-2 gap-3">
            <Field label="Room">{resident ? `${resident.block_name} · ${resident.room_number}${resident.bed_code ? ` · ${resident.bed_code}` : ""}` : "—"}</Field>
            <Field label="Guardian phone">{guardian ? `${guardian.name} · ${guardian.phone || "no phone"}` : "No verified parent linked"}</Field>
            <Field label="Destination">{pass.destination || "—"}</Field>
            <Field label="Reason">{pass.reason}</Field>
            <Field label="Expected out">{when(pass.leaves_at)}</Field>
            <Field label="Expected back">{when(pass.returns_at)}</Field>
            <Field label="Checked out">{when(pass.actual_out_at)}</Field>
            <Field label="Checked in">{when(pass.actual_in_at)}{pass.returned_late ? " (late)" : ""}</Field>
          </dl>
          {pass.decision_note && <p className="rounded-lg bg-ink-900/5 px-3 py-2 text-sm">{pass.status === "rejected" ? "Rejected: " : "Note: "}{pass.decision_note}</p>}
          <PassDecision iid={iid} pass={pass} onChanged={onChanged} />
          <div className="flex gap-2"><PassActions iid={iid} pass={pass} onChanged={onChanged} /></div>
        </div>
      )}
    </DetailDrawer>
  );
}
