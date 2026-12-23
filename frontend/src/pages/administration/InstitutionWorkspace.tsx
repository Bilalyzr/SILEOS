/** /administration/institution */
import { AcademicYearsTab } from "./components/AcademicYearsTab";
import { CampusesTab } from "./components/CampusesTab";
import { IdentityTab } from "./components/IdentityTab";
import { TabbedFrame } from "./components/TabbedFrame";

export function InstitutionWorkspace() {
  return (
    <TabbedFrame title="Institution & Multi-Campus Master" subtitle="Official identity, branches and academic years." permission="administration.plan.manage"
      tabs={[
        { key: "identity", label: "Identity & Branding", render: (id) => <IdentityTab institutionId={id} /> },
        { key: "campuses", label: "Campuses / Branches", render: (id) => <CampusesTab institutionId={id} /> },
        { key: "years", label: "Academic Years", render: (id) => <AcademicYearsTab institutionId={id} /> },
      ]} />
  );
}
