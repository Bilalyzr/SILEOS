/** The guarded actions, then what has already been done. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { governanceApi } from "@/api/governance";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import type { OverrideActionLog } from "@/types/governance";
import { when } from "../people-access/shared";
import { OVERRIDE_ACTIONS } from "./overrideActions";
import { OverridePanel } from "./OverridePanel";
import { Pill } from "./ui";

const COLUMNS: DataTableColumn<OverrideActionLog>[] = [
  { key: "executedAt", header: "Time", render: (o) => <span className="tabular-nums text-xs">{when(o.executedAt, "—")}</span> },
  { key: "overrideType", header: "Override", render: (o) => o.overrideType.replace(/_/g, " ").toLowerCase() },
  { key: "targetId", header: "Target ID" },
  { key: "reason", header: "Justification" },
  { key: "executedBy", header: "By" },
  { key: "status", header: "Result", render: (o) => <Pill tone={o.status === "EXECUTED" ? "good" : "bad"}>{o.status.toLowerCase()}</Pill> },
];

export function OverrideDesk() {
  const client = useQueryClient();
  const history = useQuery({ queryKey: ["gov", "overrides"], queryFn: governanceApi.overrides });
  const refresh = () => void client.invalidateQueries({ queryKey: ["gov", "overrides"] });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-3">
        {OVERRIDE_ACTIONS.map((action) => <OverridePanel key={action.type} action={action} onDone={refresh} />)}
      </div>
      <h3 className="text-sm font-semibold text-ink-900">Recent overrides</h3>
      {history.isError ? <p role="alert" className="text-sm text-red-600">The history could not be loaded.</p> : (
        <DataTable<OverrideActionLog> rows={history.data ?? []} columns={COLUMNS} loading={history.isLoading} rowKey={(o) => o.id} searchKeys={[]} emptyTitle="No overrides yet" />
      )}
    </div>
  );
}
