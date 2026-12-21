import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { AdmissionApplication } from "@/types/campus-admin";
import { Pills } from "../shared/kit";
import { ApplicationDrawer } from "./ApplicationDrawer";
import { STAGE_LABEL, STAGE_PILLS, countByStage, type StageFilter } from "./stages";

export function PipelineTab({ institutionId }: { institutionId: number }) {
  const [stage, setStage] = React.useState<StageFilter>("ALL");
  const [open, setOpen] = React.useState<number | null>(null);
  const query = useQuery({ queryKey: ["desk-applications", institutionId], queryFn: () => campusAdmin.applications(institutionId) });
  const rows = query.data ?? [];
  const counts = countByStage(rows);
  const shown = stage === "ALL" ? rows : rows.filter((r) => r.stage === stage);
  const columns: DataTableColumn<AdmissionApplication>[] = [
    { key: "application_no", header: "No." },
    { key: "applicant_name", header: "Applicant" },
    { key: "email", header: "Email" },
    { key: "entrance_score", header: "Score", render: (r) => <span className="tabular-nums">{r.entrance_score ?? "—"}</span> },
    { key: "stage", header: "Stage", render: (r) => <StatusBadge status={r.stage === "ENROLLED" ? "active" : r.stage === "REJECTED" ? "rejected" : "pending"} label={STAGE_LABEL[r.stage]} /> },
  ];
  if (query.isError) return <CampusOsError message="The application pipeline could not be loaded." retry={() => void query.refetch()} />;
  return (
    <div className="space-y-4">
      <Pills value={stage} onChange={setStage} items={STAGE_PILLS.map((p) => ({ ...p, count: counts[p.key] }))} />
      <DataTable<AdmissionApplication>
        columns={columns} rows={shown} loading={query.isLoading} rowKey={(r) => r.id} onRowClick={(r) => setOpen(r.id)}
        searchKeys={["application_no", "applicant_name", "email"]} searchPlaceholder="Search applicants…"
        emptyTitle="No applications here" emptyDescription="Applications appear when someone applies or you add one."
      />
      <ApplicationDrawer institutionId={institutionId} applicationId={open} onClose={() => setOpen(null)} />
    </div>
  );
}
