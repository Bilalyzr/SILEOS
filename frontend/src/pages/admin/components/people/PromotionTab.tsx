import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { AlumniRow } from "@/types/campus-admin";
import { Section } from "../shared/kit";
import { PromotionWizard } from "./PromotionWizard";

export function PromotionTab({ institutionId }: { institutionId: number }) {
  const query = useQuery({ queryKey: ["desk-alumni", institutionId], queryFn: () => campusAdmin.alumni(institutionId) });
  const columns: DataTableColumn<AlumniRow>[] = [
    { key: "admission_number", header: "Admission No", render: (r) => <span className="font-mono">{r.admission_number}</span> },
    { key: "name", header: "Student" },
    { key: "status", header: "Outcome", render: (r) => <StatusBadge status={r.status === "completed" ? "done" : r.status === "withdrawn" ? "cancelled" : "closed"} label={r.status === "completed" ? "Graduated" : r.status} /> },
    { key: "joined_on", header: "Joined" },
    { key: "completed_on", header: "Left on", render: (r) => r.completed_on ?? "—" },
    { key: "exit_reason", header: "Reason", render: (r) => r.exit_reason || "—" },
  ];
  return (
    <div className="space-y-6">
      <Section title="Promote a batch"><PromotionWizard institutionId={institutionId} /></Section>
      <Section title="Alumni and exits">
        {query.isError ? <CampusOsError message="The archive could not be loaded." retry={() => void query.refetch()} /> : (
          <DataTable<AlumniRow> columns={columns} rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => r.member_id} searchKeys={["name", "admission_number"]}
            searchPlaceholder="Search the archive…" emptyTitle="No graduates or withdrawals yet" emptyDescription="Students who complete, withdraw or transfer are kept here." />
        )}
      </Section>
    </div>
  );
}
