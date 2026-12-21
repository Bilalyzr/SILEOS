/** /admissions/desk: application pipeline, program seat quotas and the enrolled handover log. */
import * as React from "react";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { DeskPage } from "./components/shared/DeskPage";
import { PipelineTab } from "./components/admissions/PipelineTab";
import { QuotasTab } from "./components/admissions/QuotasTab";
import { HandoverTab } from "./components/admissions/HandoverTab";
import { NewApplicationModal } from "./components/admissions/NewApplicationModal";

export default function AdmissionsDesk() {
  const [adding, setAdding] = React.useState(false);
  return (
    <DeskPage
      permission="admissions.applications.view" title="Admissions & Enrollment"
      subtitle="Move applicants from inquiry to enrolled student, watch seats, and hand over to Finance."
      actions={(ws) => (
        <PermissionGate permission="admissions.applications.edit">
          <Button onClick={() => setAdding(true)}>New Application</Button>
          <NewApplicationModal institutionId={ws.institutionId} open={adding} onClose={() => setAdding(false)} />
        </PermissionGate>
      )}
      tabs={[
        { key: "pipeline", label: "Application Pipeline", render: (id) => <PipelineTab institutionId={id} /> },
        { key: "quotas", label: "Program Seat Quotas", render: (id) => <QuotasTab institutionId={id} /> },
        { key: "handover", label: "Enrolled Handover Log", render: (id) => <HandoverTab institutionId={id} /> },
      ]}
    />
  );
}
