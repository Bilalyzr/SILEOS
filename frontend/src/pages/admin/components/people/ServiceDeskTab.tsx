import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { ServiceRequest } from "@/types/campus-admin";
import { Pills } from "../shared/kit";
import { RequestDrawer, TYPE_LABEL } from "./RequestDrawer";

type Group = "ALL" | "BONAFIDE" | "STUDY_CONDUCT" | "TC_REQUEST" | "ID_REISSUE" | "GRIEVANCE";
const GROUPS: readonly { key: Group; label: string; types: readonly string[] }[] = [
  { key: "ALL", label: "All", types: [] },
  { key: "BONAFIDE", label: "Bonafide", types: ["BONAFIDE"] },
  { key: "STUDY_CONDUCT", label: "Study/Conduct", types: ["STUDY_CERT", "CONDUCT_CERT"] },
  { key: "TC_REQUEST", label: "TC", types: ["TC_REQUEST"] },
  { key: "ID_REISSUE", label: "ID Reissue", types: ["ID_REISSUE"] },
  { key: "GRIEVANCE", label: "Grievance", types: ["GRIEVANCE"] },
];
const TONE = { SUBMITTED: "pending", IN_REVIEW: "pending", READY: "approved", REJECTED: "rejected" } as const;

export function ServiceDeskTab({ institutionId }: { institutionId: number }) {
  const [group, setGroup] = React.useState<Group>("ALL");
  const [open, setOpen] = React.useState<number | null>(null);
  const query = useQuery({ queryKey: ["desk-requests", institutionId], queryFn: () => campusAdmin.requests(institutionId) });
  const rows = query.data ?? [];
  const inGroup = (g: Group, r: ServiceRequest) => g === "ALL" || GROUPS.find((x) => x.key === g)!.types.includes(r.request_type);
  const shown = rows.filter((r) => inGroup(group, r));
  const columns: DataTableColumn<ServiceRequest>[] = [
    { key: "id", header: "#", render: (r) => <span className="tabular-nums">{r.id}</span> },
    { key: "student", header: "Student" },
    { key: "request_type", header: "Type", render: (r) => TYPE_LABEL[r.request_type] ?? r.request_type },
    { key: "purpose", header: "Purpose" },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={TONE[r.status]} label={r.status.replace("_", " ").toLowerCase()} /> },
  ];
  if (query.isError) return <CampusOsError message="The service desk could not be loaded." retry={() => void query.refetch()} />;
  return (
    <div className="space-y-4">
      <Pills value={group} onChange={setGroup} items={GROUPS.map((g) => ({ key: g.key, label: g.label, count: rows.filter((r) => inGroup(g.key, r)).length }))} />
      <DataTable<ServiceRequest> columns={columns} rows={shown} loading={query.isLoading} rowKey={(r) => r.id} onRowClick={(r) => setOpen(r.id)}
        searchKeys={["student", "purpose"]} searchPlaceholder="Search requests…" emptyTitle="No requests" emptyDescription="Student requests from /student/requests land here." />
      <RequestDrawer institutionId={institutionId} request={rows.find((r) => r.id === open) ?? null} onClose={() => setOpen(null)} />
    </div>
  );
}
