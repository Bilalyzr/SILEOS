import type { ProfileRecord } from "./profile-types";

const show = (v: string | null | undefined) => (v && v.trim() ? v : "Not on record");

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return <div className="flex justify-between gap-3 text-sm"><dt className="text-ink-500">{label}</dt><dd className="min-w-0 truncate text-right font-medium text-ink-900">{show(value)}</dd></div>;
}

/** Verified master-record fields: written by campus staff, read-only for the student. */
export function ProfileDetails({ p }: { p: ProfileRecord }) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="min-w-0 rounded-xl border border-ink-900/10 bg-white p-5">
        <h3 className="mb-3 text-sm font-semibold text-ink-900">Academic and personal</h3>
        <dl className="space-y-2">
          <Row label="Department" value={p.department} />
          <Row label="Date of birth" value={p.date_of_birth ? new Date(p.date_of_birth).toLocaleDateString() : ""} />
          <Row label="Blood group" value={p.blood_group} />
          <Row label="Medical notes" value={p.medical_notes} />
        </dl>
      </section>
      <section className="min-w-0 rounded-xl border border-ink-900/10 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink-900">Parent / guardian</h3>
          <span className={`rounded-full px-2 py-0.5 text-xs ${p.guardian_verified ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
            {p.guardian_verified ? "Verified" : "Not verified"}
          </span>
        </div>
        <dl className="space-y-2">
          <Row label="Name" value={p.guardian_name} />
          <Row label="Relation" value={p.guardian_relation} />
          <Row label="Phone" value={p.guardian_phone} />
        </dl>
        <p className="mt-3 text-xs text-ink-500">Guardian and medical details are verified by the campus office. Ask the office to change them.</p>
      </section>
    </div>
  );
}
