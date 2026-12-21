/** /administration/desk: institution profile, academic policies and the grading scale. The Superadmin-only pages are separate. */
import { DeskPage } from "./components/shared/DeskPage";
import { InstitutionTab } from "./components/settings/InstitutionTab";
import { PoliciesTab } from "./components/settings/PoliciesTab";
import { GradingTab } from "./components/settings/GradingTab";

export default function SettingsDesk() {
  return (
    <DeskPage
      permission="administration.campussettings.view" title="Campus Settings"
      subtitle="How this campus is named, what its academic rules are and how results are graded."
      tabs={[
        { key: "institution", label: "Institution Profile", render: (id) => <InstitutionTab institutionId={id} /> },
        { key: "policies", label: "Academic Policies", render: (id) => <PoliciesTab institutionId={id} /> },
        { key: "grading", label: "Grading Scale", render: (id) => <GradingTab institutionId={id} /> },
      ]}
    />
  );
}
