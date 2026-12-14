import type { HostelResident } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDate, formatMoney, readable } from "@/components/institutions/CampusOsPrimitives";
import { FeeBadge } from "./FeeBadge";

const NOT_RECORDED = "Not recorded";

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-xs uppercase tracking-wide text-ink-500">{label}</dt>
    <dd className="text-sm text-ink-900">{children}</dd>
  </div>
);

/**
 * Resident profile. Guardians come from approved parent links (verified by the campus). Blood group,
 * medical alerts, a local guardian and disciplinary notes have no record in Campus OS yet, so they
 * say so instead of showing made-up values.
 */
export function ResidentDrawer({ resident, onClose }: { resident: HostelResident | null; onClose: () => void }) {
  return (
    <DetailDrawer open={!!resident} onClose={onClose} title={resident?.name ?? "Resident"}>
      {resident && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-md border border-ink-900/15 bg-white px-2 py-1 text-xs font-medium">{resident.block_name} · room {resident.room_number}</span>
            <span className="rounded-md border border-ink-900/15 bg-white px-2 py-1 text-xs font-medium">Bed {resident.bed_code ?? "—"}</span>
          </div>
          <dl className="grid grid-cols-2 gap-3">
            <Field label="Gender">{resident.gender ? readable(resident.gender) : NOT_RECORDED}</Field>
            <Field label="In since">{formatDate(resident.checked_in_on)}</Field>
            <Field label="Meal plan">{resident.diet_type ? readable(resident.diet_type) : "No plan"}</Field>
            <Field label="Floor">{resident.floor || "—"}</Field>
          </dl>
          <PermissionGate permission="hostel.feestatus.badge">
            <section aria-label="Hostel fee" className="flex items-center justify-between rounded-lg border border-ink-900/10 bg-white px-3 py-2">
              <span className="text-sm font-medium">Hostel fee</span>
              <span className="flex items-center gap-2"><FeeBadge status={resident.fee_status} />{resident.fee_balance > 0 && <span className="text-sm">{formatMoney(resident.fee_balance)} owed</span>}</span>
            </section>
          </PermissionGate>
          <section aria-label="Parents and guardians">
            <h3 className="mb-1 text-sm font-semibold">Parent contacts</h3>
            {resident.guardians.length === 0 ? (
              <p className="text-sm text-ink-500">No verified parent is linked to this student.</p>
            ) : (
              <ul className="space-y-2">
                {resident.guardians.map((g) => (
                  <li key={g.email} className="rounded-lg border border-ink-900/10 bg-white px-3 py-2 text-sm">
                    <div className="flex items-center justify-between gap-2"><span className="font-medium">{g.name}</span>{g.verified && <StatusBadge status="verified" />}</div>
                    <p className="text-ink-600">{g.phone || "No phone on file"} · {g.email}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-label="Health and conduct">
            <h3 className="mb-1 text-sm font-semibold">Health, local guardian and conduct</h3>
            <dl className="grid grid-cols-2 gap-3">
              <Field label="Blood group">{NOT_RECORDED}</Field>
              <Field label="Medical alerts">{NOT_RECORDED}</Field>
              <Field label="Local guardian">{NOT_RECORDED}</Field>
              <Field label="Disciplinary notes">{NOT_RECORDED}</Field>
            </dl>
            <p className="mt-2 text-xs text-ink-500">Campus OS does not store these yet. They will show here once a record exists.</p>
          </section>
        </div>
      )}
    </DetailDrawer>
  );
}
