import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { HandoverRow } from "@/types/campus-admin";
import { inr } from "../shared/kit";

const INVOICE_TONE: Record<string, string> = { PAID: "paid", PARTIALLY_PAID: "pending", OVERDUE: "overdue", ISSUED: "pending", DRAFT: "draft", VOIDED: "cancelled", NONE: "draft" };

export function HandoverTab({ institutionId }: { institutionId: number }) {
  const query = useQuery({ queryKey: ["desk-handover", institutionId], queryFn: () => campusAdmin.enrollments(institutionId) });
  const columns: DataTableColumn<HandoverRow>[] = [
    { key: "roll_no", header: "Roll No", render: (r) => <span className="font-mono tabular-nums">{r.roll_no || "—"}</span> },
    { key: "name", header: "Student" },
    { key: "batch", header: "Batch" },
    { key: "invoice_number", header: "Invoice", render: (r) => r.invoice_number || "—" },
    { key: "invoice_status", header: "Finance", render: (r) => <StatusBadge status={INVOICE_TONE[r.invoice_status] ?? "pending"} label={r.invoice_status === "NONE" ? "No invoice" : r.invoice_status.toLowerCase().replace("_", " ")} /> },
    { key: "balance_due", header: "Due", render: (r) => <span className="tabular-nums">{inr(r.balance_due)}</span> },
  ];
  if (query.isError) return <CampusOsError message="The handover log could not be loaded." retry={() => void query.refetch()} />;
  return (
    <DataTable<HandoverRow>
      columns={columns} rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => r.application_id}
      searchKeys={["name", "roll_no", "batch", "invoice_number"]} searchPlaceholder="Search enrolled students…"
      emptyTitle="Nobody enrolled yet" emptyDescription="Students appear here with their roll number and invoice as soon as you enroll them."
    />
  );
}
