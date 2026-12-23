/** Search and filters for the audit log; the server applies them. */
import type { AuditFilters, AuditModule, Severity } from "@/types/governance";
import { FIELD } from "./ui";

const MODULES: AuditModule[] = ["AUTH", "RBAC", "FINANCE", "EXAMS", "HOSTEL", "TRANSPORT", "ADMISSIONS", "SETTINGS", "SYSTEM"];
const SEVERITIES: Severity[] = ["INFO", "WARNING", "CRITICAL"];
const title = (text: string) => (text === "RBAC" ? text : text.charAt(0) + text.slice(1).toLowerCase());

export function AuditToolbar({ value, onChange }: { value: AuditFilters; onChange: (next: AuditFilters) => void }) {
  const set = (patch: AuditFilters) => onChange({ ...value, ...patch });
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
      <input aria-label="Search actor, target or action" placeholder="Actor, target or action" maxLength={80} className={FIELD} value={value.q ?? ""} onChange={(e) => set({ q: e.target.value })} />
      <select aria-label="Module" className={FIELD} value={value.module ?? ""} onChange={(e) => set({ module: e.target.value as AuditModule | "" })}>
        <option value="">All modules</option>
        {MODULES.map((m) => <option key={m} value={m}>{title(m)}</option>)}
      </select>
      <select aria-label="Severity" className={FIELD} value={value.severity ?? ""} onChange={(e) => set({ severity: e.target.value as Severity | "" })}>
        <option value="">All severities</option>
        {SEVERITIES.map((s) => <option key={s} value={s}>{title(s)}</option>)}
      </select>
      <input type="date" aria-label="From date" className={FIELD} value={value.start ?? ""} onChange={(e) => set({ start: e.target.value })} />
      <input type="date" aria-label="To date" className={FIELD} value={value.end ?? ""} onChange={(e) => set({ end: e.target.value })} />
    </div>
  );
}
