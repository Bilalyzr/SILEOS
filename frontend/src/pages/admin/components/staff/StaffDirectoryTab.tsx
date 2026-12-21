import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { StaffRow } from "@/types/campus-admin";
import { AddStaffModal } from "./AddStaffModal";

export function StaffDirectoryTab({ institutionId }: { institutionId: number }) {
  const [adding, setAdding] = React.useState(false);
  const staff = useQuery({ queryKey: ["desk-staff", institutionId], queryFn: () => campusAdmin.staff(institutionId) });
  const departments = useQuery({ queryKey: ["desk-departments", institutionId], queryFn: () => campusAdmin.departments(institutionId) });
  const dept = (id: number | null) => departments.data?.find((d) => d.id === id)?.name ?? "—";
  const columns: DataTableColumn<StaffRow>[] = [
    { key: "emp_code", header: "Code", render: (s) => <span className="font-mono">{s.emp_code || "—"}</span> },
    { key: "name", header: "Name" }, { key: "designation", header: "Designation", render: (s) => s.designation || "—" },
    { key: "department", header: "Department", searchValue: (s) => dept(s.department_id), render: (s) => dept(s.department_id) },
    { key: "member_role", header: "Role", render: (s) => s.member_role },
    { key: "staff_type", header: "Type", render: (s) => (s.staff_type === "TEACHING" ? "Teaching" : "Non-teaching") },
    { key: "status", header: "Status", render: (s) => <StatusBadge status={s.status === "ACTIVE" ? "active" : s.status === "ON_LEAVE" ? "pending" : "closed"} label={s.status.replace("_", " ").toLowerCase()} /> },
  ];
  const filters: DataTableFilter<StaffRow>[] = [
    { key: "department", label: "Department", options: (departments.data ?? []).map((d) => ({ label: d.name, value: String(d.id) })), predicate: (s, v) => String(s.department_id) === v },
    { key: "type", label: "Type", options: [{ label: "Teaching", value: "TEACHING" }, { label: "Non-teaching", value: "NON_TEACHING" }], predicate: (s, v) => s.staff_type === v },
    { key: "status", label: "Status", options: [{ label: "Active", value: "ACTIVE" }, { label: "On leave", value: "ON_LEAVE" }, { label: "Inactive", value: "INACTIVE" }], predicate: (s, v) => s.status === v },
  ];
  if (staff.isError) return <CampusOsError message="The staff directory could not be loaded." retry={() => void staff.refetch()} />;
  return (
    <div className="space-y-3">
      <PermissionGate permission="staff.directory.view"><div className="flex justify-end"><Button onClick={() => setAdding(true)}>Add Staff</Button></div></PermissionGate>
      <DataTable<StaffRow> columns={columns} rows={staff.data ?? []} filters={filters} loading={staff.isLoading} rowKey={(s) => s.id}
        searchKeys={["name", "email", "emp_code", "designation"]} searchPlaceholder="Search staff…" exportCsv={{ filename: "staff" }} emptyTitle="No staff yet" emptyDescription="Add the first staff member." />
      <AddStaffModal institutionId={institutionId} open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
