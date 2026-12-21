import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { WorkloadRow } from "@/types/campus-admin";
import { Meter } from "../shared/kit";
import { AllocationDrawer } from "./AllocationDrawer";

export function WorkloadTab({ institutionId }: { institutionId: number }) {
  const [open, setOpen] = React.useState<number | null>(null);
  const query = useQuery({ queryKey: ["desk-workload", institutionId], queryFn: () => campusAdmin.workload(institutionId) });
  const rows = query.data ?? [];
  const columns: DataTableColumn<WorkloadRow>[] = [
    { key: "name", header: "Teacher" },
    { key: "hours", header: "Weekly hours", searchValue: () => "", render: (r) => (
      <div className="w-40 space-y-1"><span className="text-sm tabular-nums" data-testid="weekly-hours">{r.weekly_hours} / {r.max_weekly_hours || "no cap"}</span>
        <Meter value={r.weekly_hours} max={r.max_weekly_hours} tone={r.over_cap ? "bad" : "ok"} /></div>
    ) },
    { key: "periods", header: "Periods", render: (r) => <span className="tabular-nums">{r.periods}</span> },
    { key: "batches", header: "Batches", searchValue: (r) => r.batches.join(" "), render: (r) => r.batches.join(", ") || "—" },
    { key: "courses", header: "Courses", searchValue: (r) => r.courses.join(" "), render: (r) => r.courses.join(", ") || "—" },
    { key: "over_cap", header: "Load", searchValue: () => "", render: (r) => <StatusBadge status={r.over_cap ? "overdue" : "active"} label={r.over_cap ? "Over cap" : "Within cap"} /> },
  ];
  if (query.isError) return <CampusOsError message="Workload could not be loaded." retry={() => void query.refetch()} />;
  return (
    <>
      <DataTable<WorkloadRow> columns={columns} rows={rows} loading={query.isLoading} rowKey={(r) => r.member_id} onRowClick={(r) => setOpen(r.member_id)}
        searchKeys={["name"]} searchPlaceholder="Search teachers…" emptyTitle="No teachers yet" emptyDescription="Add teachers under Staff Directory first." />
      <AllocationDrawer institutionId={institutionId} teacher={rows.find((r) => r.member_id === open) ?? null} onClose={() => setOpen(null)} />
    </>
  );
}
