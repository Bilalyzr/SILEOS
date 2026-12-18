import { campRoleLabel } from "@/utils/camp-roles";

interface Props { name: string; email: string; campus: string; role: string; since?: string; qr?: string; code?: string }

/** The student's digital ID: account, campus and a scannable QR that carries only an opaque campus code. */
export function DigitalIdCard({ name, email, campus, role, since, qr, code }: Props) {
  const initial = (name.trim()[0] ?? "S").toUpperCase();
  return (
    <section className="min-w-0 rounded-xl border border-ink-900/10 bg-white p-5" data-testid="digital-id">
      <h3 className="mb-3 text-sm font-semibold text-ink-900">Digital ID</h3>
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-copper-500 text-2xl font-semibold text-white">{initial}</div>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-ink-900">{name}</p>
          <p className="truncate text-sm text-ink-500">{campus}</p>
          <p className="text-xs uppercase tracking-wide text-copper-550">{campRoleLabel(role)}</p>
        </div>
      </div>
      <dl className="mt-4 space-y-1.5 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-ink-500">Email</dt><dd className="truncate font-medium text-ink-900">{email || "Not set"}</dd></div>
        {since ? <div className="flex justify-between gap-3"><dt className="text-ink-500">Member since</dt><dd className="font-medium text-ink-900">{since}</dd></div> : null}
      </dl>
      {qr ? <img src={qr} alt="Student ID QR code" className="mx-auto mt-4 h-36 w-36" /> : null}
      {code ? <p className="mt-1 text-center font-mono text-[11px] text-ink-500">{code}</p> : null}
    </section>
  );
}
