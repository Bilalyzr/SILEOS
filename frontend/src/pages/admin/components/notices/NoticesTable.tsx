import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusOps } from "@/api/campus-admin-ops";
import type { Notice } from "@/types/campus-ops";
import { notify } from "../shared/kit";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const TONE = { NORMAL: "open", IMPORTANT: "pending", URGENT: "overdue" } as const;

/** Active or archived notices, with Pin and Unpublish. */
export function NoticesTable({ institutionId, archived }: { institutionId: number; archived: boolean }) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["desk-notices", institutionId], queryFn: () => campusOps.notices(institutionId) });
  const done = () => void qc.invalidateQueries({ queryKey: ["desk-notices", institutionId] });
  const pin = useMutation({ mutationFn: (n: Notice) => campusOps.pinNotice(institutionId, n.id, !n.pinned), onSuccess: done, onError: notify.fail });
  const unpublish = useMutation({ mutationFn: (n: Notice) => campusOps.unpublishNotice(institutionId, n.id), onSuccess: () => { notify.ok("Unpublished. It has left every feed"); done(); }, onError: notify.fail });
  const rows = (query.data ?? []).filter((n) => (n.state === "ACTIVE") === !archived);
  const columns: DataTableColumn<Notice>[] = [
    { key: "title", header: "Notice", render: (n) => <span className="font-medium">{n.pinned ? "📌 " : ""}{n.title}</span> },
    { key: "priority", header: "Priority", searchValue: (n) => n.priority, render: (n) => <StatusBadge status={TONE[n.priority]} label={n.priority.toLowerCase()} /> },
    { key: "audience", header: "Audience" }, { key: "category", header: "Category" },
    { key: "published_at", header: "Published", render: (n) => <span className="tabular-nums">{day(n.published_at)}</span> },
    { key: "expires_at", header: archived ? "State" : "Expires", searchValue: () => "", render: (n) => (archived ? n.state.toLowerCase() : <span className="tabular-nums">{day(n.expires_at)}</span>) },
    { key: "actions", header: "", searchValue: () => "", render: (n) => archived ? null : (
      <PermissionGate permission="administration.campussettings.view"><span className="flex gap-1">
        <Button size="sm" variant="outline" disabled={pin.isPending} onClick={() => pin.mutate(n)}>{n.pinned ? "Unpin" : "Pin"}</Button>
        <Button size="sm" variant="outline" disabled={unpublish.isPending} onClick={() => unpublish.mutate(n)}>Unpublish</Button>
      </span></PermissionGate>) },
  ];
  if (query.isError) return <CampusOsError message="Notices could not be loaded." retry={() => void query.refetch()} />;
  return <DataTable<Notice> columns={columns} rows={rows} loading={query.isLoading} rowKey={(n) => n.id} searchKeys={["title", "audience", "category"]} searchPlaceholder="Search notices…" emptyTitle={archived ? "No archived notices" : "No active notices"} emptyDescription={archived ? "Unpublished and expired notices are kept here." : "Publish a notice to reach students and teachers."} />;
}
