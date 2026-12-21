import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { DirectoryStudent } from "@/types/campus-admin";
import { StudentDrawer } from "./StudentDrawer";

const uniq = (rows: readonly DirectoryStudent[], pick: (r: DirectoryStudent) => string) =>
  [...new Set(rows.map(pick).filter(Boolean))].sort().map((v) => ({ label: v, value: v }));

export function StudentDirectoryTab({ institutionId }: { institutionId: number }) {
  const [open, setOpen] = React.useState<number | null>(null);
  const query = useQuery({ queryKey: ["desk-students", institutionId], queryFn: () => campusAdmin.students(institutionId) });
  const rows = query.data ?? [];
  const columns: DataTableColumn<DirectoryStudent>[] = [
    { key: "roll_no", header: "Roll No", render: (r) => <span className="font-mono tabular-nums">{r.roll_no || "—"}</span> },
    { key: "name", header: "Student" },
    { key: "program", header: "Program", render: (r) => r.program || "—" },
    { key: "batch", header: "Batch", render: (r) => r.batch || "—" },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
    { key: "residency", header: "Resident", searchValue: () => "", render: (r) => (
      <span className="flex gap-1">{r.hostel ? <Badge size="sm" variant="default">Hostel</Badge> : null}{r.transport ? <Badge size="sm" variant="default">Transport</Badge> : null}{!r.hostel && !r.transport ? "—" : null}</span>
    ) },
    { key: "finance_clearance", header: "Finance", render: (r) => <StatusBadge status={r.finance_clearance === "CLEAR" ? "paid" : "overdue"} label={r.finance_clearance === "CLEAR" ? "Clear" : "Dues"} /> },
  ];
  const filters: DataTableFilter<DirectoryStudent>[] = [
    { key: "program", label: "Program", options: uniq(rows, (r) => r.program), predicate: (r, v) => r.program === v },
    { key: "batch", label: "Batch", options: uniq(rows, (r) => r.batch), predicate: (r, v) => r.batch === v },
    { key: "status", label: "Status", options: uniq(rows, (r) => r.status), predicate: (r, v) => r.status === v },
    { key: "resident", label: "Resident", options: [{ label: "Hostel", value: "hostel" }, { label: "Transport", value: "transport" }], predicate: (r, v) => (v === "hostel" ? r.hostel : r.transport) },
    { key: "finance", label: "Finance", options: [{ label: "Clear", value: "CLEAR" }, { label: "Dues", value: "DUES" }], predicate: (r, v) => r.finance_clearance === v },
  ];
  if (query.isError) return <CampusOsError message="The student directory could not be loaded." retry={() => void query.refetch()} />;
  return (
    <>
      <DataTable<DirectoryStudent>
        columns={columns} rows={rows} filters={filters} loading={query.isLoading} rowKey={(r) => r.member_id} onRowClick={(r) => setOpen(r.member_id)}
        searchKeys={["name", "email", "roll_no", "batch", "program"]} searchPlaceholder="Search by name, roll no, batch…" exportCsv={{ filename: "students" }}
        emptyTitle="No students yet" emptyDescription="Enroll an applicant or import a CSV to fill the directory."
      />
      <StudentDrawer institutionId={institutionId} memberId={open} onClose={() => setOpen(null)} />
    </>
  );
}
