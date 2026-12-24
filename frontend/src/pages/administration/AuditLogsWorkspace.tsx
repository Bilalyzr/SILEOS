/** /administration/audit-logs: the immutable record of who changed what. */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { usePermission } from "@/auth/rbac/usePermission";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { WorkspaceFrame, useWorkspace } from "@/pages/campus/workspace-helpers";
import type { AuditFilters, SystemAuditLog } from "@/types/governance";
import { AuditDrawer } from "./components/AuditDrawer";
import { AuditToolbar } from "./components/AuditToolbar";
import { Pill, saveBlob } from "./components/ui";
import { errorText, roleLabel, when } from "./people-access/shared";

const PAGE = 500;
const TONE = { INFO: "plain", WARNING: "warn", CRITICAL: "bad" } as const;
const COLUMNS: DataTableColumn<SystemAuditLog>[] = [
  { key: "createdAt", header: "Time", render: (r) => <span className="whitespace-nowrap tabular-nums text-xs">{when(r.createdAt, "—")}</span> },
  { key: "actorName", header: "Actor", render: (r) => <span>{r.actorName} <Pill>{roleLabel(r.actorRole)}</Pill></span> },
  { key: "module", header: "Module", render: (r) => <Pill>{r.module}</Pill> },
  { key: "action", header: "Action", render: (r) => <span>{r.action}{r.targetLabel ? <span className="text-ink-500"> · {r.targetLabel}</span> : null}</span> },
  { key: "severity", header: "Severity", render: (r) => <Pill tone={TONE[r.severity]}>{r.severity}</Pill> },
  { key: "ipAddress", header: "IP address", render: (r) => <span className="tabular-nums text-xs">{r.ipAddress || "—"}</span> },
];

export function AuditLogsWorkspace() {
  const [filters, setFilters] = React.useState<AuditFilters>({});
  const [entry, setEntry] = React.useState<SystemAuditLog | null>(null);
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const logs = useQuery({ queryKey: ["gov", "audit", filters], queryFn: () => governanceApi.auditLogs({ ...filters, limit: PAGE }) });
  const total = logs.data?.total ?? 0;

  const exportAs = async (format: "csv" | "json") => {
    try { saveBlob(await governanceApi.auditExport(filters, format), `audit-log.${format}`); }
    catch (error) { toast.error(errorText(error, "The export failed.")); }
  };

  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission="administration.auditlogs.view" title="System Audit Logs" subtitle="Every governed change, with who made it and why.">
      <div className="space-y-3">
        <AuditToolbar value={filters} onChange={setFilters} />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-600">
          <span>{total > PAGE ? `Showing the newest ${PAGE} of ${total}. Export holds up to 20,000.` : `${total} entries`}</span>
          <Button type="button" variant="outline" onClick={() => void exportAs("csv")}>Export CSV</Button>
          <Button type="button" variant="outline" onClick={() => void exportAs("json")}>Export JSON</Button>
        </div>
        {logs.isError ? <p role="alert" className="text-sm text-red-600">{errorText(logs.error, "The audit log could not be loaded.")}</p> : (
          <DataTable<SystemAuditLog> rows={logs.data?.items ?? []} columns={COLUMNS} loading={logs.isLoading} rowKey={(r) => r.id}
            searchKeys={[]} pageSize={25} onRowClick={setEntry} emptyTitle="No matching entries" />
        )}
      </div>
      <AuditDrawer entry={entry} onClose={() => setEntry(null)} />
    </WorkspaceFrame>
  );
}
