import { initials } from "@/components/institutions/CampusOsPrimitives";
import type { AdminProfile } from "@/types/campus-ops";

/** Avatar initials, name, email and the role and campus jurisdiction badges. */
export function IdentityCard({ p }: { p: AdminProfile }) {
  return (
    <section className="flex items-start gap-4 rounded-xl border border-ink-900/10 bg-white p-5" aria-label="Identity">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-copper-500 text-xl font-semibold text-white" aria-hidden="true">{initials(p.name)}</div>
      <div className="min-w-0 space-y-1">
        <h2 className="text-lg font-semibold text-ink-900">{p.name}</h2>
        <p className="truncate text-sm text-ink-600">{p.email}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <span className={`rounded-full px-3 py-1 text-xs font-medium ${p.superadmin ? "bg-ink-900 text-white" : "bg-copper-500/15 text-copper-700"}`} data-testid="role-badge">{p.role_label}</span>
          <span className="rounded-full border border-ink-900/15 px-3 py-1 text-xs text-ink-700" data-testid="jurisdiction-badge">{p.jurisdiction}</span>
        </div>
      </div>
    </section>
  );
}
