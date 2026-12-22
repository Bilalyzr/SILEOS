/** /people/desk: student master directory, certificate and service desk, promotion and alumni. */
import * as React from "react";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { DeskPage } from "./components/shared/DeskPage";
import { StudentDirectoryTab } from "./components/people/StudentDirectoryTab";
import { ServiceDeskTab } from "./components/people/ServiceDeskTab";
import { PromotionTab } from "./components/people/PromotionTab";
import { ViewAsTab } from "./components/people/ViewAsTab";
import { ImportModal } from "./components/people/ImportModal";

export default function PeopleDesk() {
  const [importing, setImporting] = React.useState(false);
  return (
    <DeskPage
      permission="people.members.view" title="People & Student Master"
      subtitle="Every student in one place, the certificate desk, and the move from one batch to the next."
      actions={(ws) => (
        <PermissionGate permission="people.members.invite">
          <Button variant="outline" onClick={() => setImporting(true)}>Bulk Import CSV</Button>
          <ImportModal institutionId={ws.institutionId} open={importing} onClose={() => setImporting(false)} />
        </PermissionGate>
      )}
      tabs={[
        { key: "directory", label: "Master Student Directory", render: (id) => <StudentDirectoryTab institutionId={id} /> },
        { key: "desk", label: "Certificate & Service Desk", render: (id) => <ServiceDeskTab institutionId={id} /> },
        { key: "promotion", label: "Promotion & Alumni", render: (id) => <PromotionTab institutionId={id} /> },
        { key: "view-as", label: "View as", render: (id) => <ViewAsTab institutionId={id} /> },
      ]}
    />
  );
}
