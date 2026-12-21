/** /approvals/desk: the cross-campus maker-checker queue and the Finance / Hostel / Transport oversight strip. */
import { DeskPage } from "./components/shared/DeskPage";
import { QueueTab } from "./components/approvals/QueueTab";
import { OversightTab } from "./components/approvals/OversightTab";

export default function ApprovalsDesk() {
  return (
    <DeskPage
      permission="administration.campussettings.view" title="Approvals"
      subtitle="Everything waiting for a decision, and how Finance, Hostel and Transport are doing."
      tabs={[
        { key: "queue", label: "Approval Queue", render: (id) => <QueueTab institutionId={id} /> },
        { key: "oversight", label: "Department Oversight", render: (id) => <OversightTab institutionId={id} /> },
      ]}
    />
  );
}
