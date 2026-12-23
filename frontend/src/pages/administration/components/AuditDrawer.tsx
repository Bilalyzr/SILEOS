/** One audit entry: who, from where, why, and what changed field by field. */
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import type { SystemAuditLog } from "@/types/governance";
import { roleLabel, when } from "../people-access/shared";
import { diffRows, plainSummary } from "./auditDiff";

export function AuditDrawer({ entry, onClose }: { entry: SystemAuditLog | null; onClose: () => void }) {
  const rows = entry ? diffRows(entry.beforeSummary, entry.afterSummary) : null;
  const facts: [string, string][] = entry ? [
    ["When", when(entry.createdAt, "—")], ["Actor", `${entry.actorName} (${roleLabel(entry.actorRole)})`], ["Action", entry.action],
    ["Module", entry.module], ["Severity", entry.severity], ["Target", entry.targetLabel || `${entry.targetType} ${entry.targetId}`.trim() || "—"],
    ["IP address", entry.ipAddress || "—"], ["Reason", entry.reason || "None recorded"],
  ] : [];

  return (
    <DetailDrawer open={!!entry} title="Audit entry" onClose={onClose} wide>
      {entry ? (
        <div className="space-y-4 text-sm">
          <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1">
            {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-500">{k}</dt><dd className="break-words text-ink-900">{v}</dd></div>)}
          </dl>
          {!entry.beforeSummary && !entry.afterSummary ? <p className="text-ink-500">No field changes were recorded.</p> : rows ? (
            <table className="w-full table-fixed text-left text-xs">
              <thead><tr className="text-ink-500"><th className="py-1">Field</th><th>Before</th><th>After</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.field} className={`border-t border-ink-900/10 align-top ${r.changed ? "bg-amber-50" : ""}`}>
                    <th scope="row" className="break-words py-1 font-medium">{r.field}</th><td className="break-words">{r.before}</td><td className="break-words">{r.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="space-y-2 text-xs">
              <p className="text-amber-800">This entry was too long to split into fields. It is shown as recorded.</p>
              <p className="break-words"><strong>Before:</strong> {plainSummary(entry.beforeSummary)}</p>
              <p className="break-words"><strong>After:</strong> {plainSummary(entry.afterSummary)}</p>
            </div>
          )}
        </div>
      ) : null}
    </DetailDrawer>
  );
}
