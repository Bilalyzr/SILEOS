/** Role changes, permission edits, invitations, suspensions and forced sign-outs. */
import { useQuery } from "@tanstack/react-query";
import { peopleAccessApi } from "@/api/people-access";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import type { SystemAuditLog } from "@/types/governance";
import { AUDIT_KEY, errorText, when } from "./shared";

const change = (log: SystemAuditLog) => [log.beforeSummary, log.afterSummary].filter(Boolean).join(" → ");

const COLUMNS: DataTableColumn<SystemAuditLog>[] = [
  { key: "createdAt", header: "When", render: (l) => <span className="text-xs">{when(l.createdAt, "")}</span> },
  { key: "actorName", header: "By" },
  { key: "action", header: "Action" },
  { key: "targetLabel", header: "Target" },
  { key: "change", header: "Change", searchValue: change, render: (l) => <span className="break-all text-xs text-ink-600">{change(l) || "—"}</span> },
  { key: "severity", header: "Severity" },
];

export function AccessAuditTab() {
  const audit = useQuery({ queryKey: AUDIT_KEY, queryFn: peopleAccessApi.audit });
  if (audit.isError) return <p role="alert" className="text-sm text-red-600">{errorText(audit.error, "The audit trail could not be loaded.")}</p>;
  return (
    <DataTable<SystemAuditLog> rows={audit.data ?? []} columns={COLUMNS} loading={audit.isLoading} rowKey={(l) => l.id} pageSize={20}
      searchKeys={["actorName", "action", "targetLabel", "change"]} emptyTitle="No access changes recorded yet" exportCsv={{ filename: "access-audit" }} />
  );
}
