import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { AdminBatch } from "@/types/campus-admin";
import { Meter } from "../shared/kit";
import { BatchModal } from "./BatchModal";

export function BatchesTab({ institutionId }: { institutionId: number }) {
  const [editing, setEditing] = React.useState<AdminBatch | null>(null);
  const [creating, setCreating] = React.useState(false);
  const batches = useQuery({ queryKey: ["desk-batches", institutionId], queryFn: () => campusAdmin.batches(institutionId) });
  const departments = useQuery({ queryKey: ["desk-departments", institutionId], queryFn: () => campusAdmin.departments(institutionId) });
  const programs = useQuery({ queryKey: ["desk-programs", institutionId], queryFn: () => campusAdmin.programs(institutionId) });
  const staff = useQuery({ queryKey: ["desk-staff", institutionId], queryFn: () => campusAdmin.staff(institutionId) });
  const dept = (id: number | null) => departments.data?.find((d) => d.id === id)?.name ?? "—";
  const prog = (id: number | null) => programs.data?.find((p) => p.id === id)?.name ?? "—";
  const mentor = (id: number | null) => staff.data?.find((s) => s.id === id)?.name ?? "Not assigned";
  const rows = batches.data ?? [];
  const years = [...new Set(rows.map((b) => b.academic_year))].sort();
  const columns: DataTableColumn<AdminBatch>[] = [
    { key: "name", header: "Batch", render: (b) => <span className="font-medium">{b.name}{b.code ? <span className="ml-2 font-mono text-xs text-ink-500">{b.code}</span> : null}</span> },
    { key: "department", header: "Department", searchValue: (b) => dept(b.department_id), render: (b) => dept(b.department_id) },
    { key: "program", header: "Program", searchValue: (b) => prog(b.program_id), render: (b) => prog(b.program_id) },
    { key: "academic_year", header: "Year" },
    { key: "seats", header: "Seats", searchValue: () => "", render: (b) => (
      <div className="w-32 space-y-1"><span className="text-sm tabular-nums" data-testid="seat-strength">{b.current_strength} / {b.max_capacity || "∞"}</span>
        <Meter value={b.current_strength} max={b.max_capacity} tone={b.max_capacity && b.current_strength >= b.max_capacity ? "bad" : "ok"} /></div>
    ) },
    { key: "mentor", header: "Class mentor", searchValue: (b) => mentor(b.mentor_member_id), render: (b) => mentor(b.mentor_member_id) },
    { key: "status", header: "Status", render: (b) => <StatusBadge status={b.status === "ACTIVE" ? "active" : "closed"} label={b.status.toLowerCase()} /> },
  ];
  const filters: DataTableFilter<AdminBatch>[] = [
    { key: "department", label: "Department", options: (departments.data ?? []).map((d) => ({ label: d.name, value: String(d.id) })), predicate: (b, v) => String(b.department_id) === v },
    { key: "program", label: "Program", options: (programs.data ?? []).map((p) => ({ label: p.name, value: String(p.id) })), predicate: (b, v) => String(b.program_id) === v },
    { key: "year", label: "Year", options: years.map((y) => ({ label: y, value: y })), predicate: (b, v) => b.academic_year === v },
    { key: "status", label: "Status", options: [{ label: "Active", value: "ACTIVE" }, { label: "Promoted", value: "PROMOTED" }, { label: "Archived", value: "ARCHIVED" }], predicate: (b, v) => b.status === v },
  ];
  if (batches.isError) return <CampusOsError message="Batches could not be loaded." retry={() => void batches.refetch()} />;
  return (
    <div className="space-y-3">
      <PermissionGate permission="batches.batches.manage"><div className="flex justify-end"><Button onClick={() => setCreating(true)}>Create Batch</Button></div></PermissionGate>
      <DataTable<AdminBatch> columns={columns} rows={rows} filters={filters} loading={batches.isLoading} rowKey={(b) => b.id} onRowClick={(b) => setEditing(b)}
        searchKeys={["name", "code", "academic_year"]} searchPlaceholder="Search batches…" emptyTitle="No batches yet" emptyDescription="Create a batch to start allocating students." />
      <BatchModal institutionId={institutionId} batch={editing} open={creating || editing !== null} onClose={() => { setCreating(false); setEditing(null); }} />
    </div>
  );
}
