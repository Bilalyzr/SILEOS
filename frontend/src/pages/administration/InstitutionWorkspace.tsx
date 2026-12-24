/** /administration/institution */
import { Link } from "react-router-dom";
import { usePermission } from "@/auth/rbac/usePermission";
import { AcademicYearsTab } from "./components/AcademicYearsTab";
import { CampusesTab } from "./components/CampusesTab";
import { IdentityTab } from "./components/IdentityTab";
import { TabbedFrame } from "./components/TabbedFrame";

export function InstitutionWorkspace() {
  const platform = usePermission().role === "superadmin"; // only SILEOS creates a campus
  return (
    <TabbedFrame title="Institution & Multi-Campus Master" subtitle="Official identity, branches and academic years." permission="administration.campussettings.edit"
      tabs={[
        { key: "identity", label: "Identity & Branding", render: (id) => <IdentityTab institutionId={id} /> },
        { key: "campuses", label: "Campuses / Branches", render: (id) => (
          <div className="space-y-3">
            {platform ? <Link to="/institutions" className="text-sm font-medium text-orange-600 underline">Create or open a campus →</Link> : null}
            <CampusesTab institutionId={id} />
          </div>
        ) },
        { key: "years", label: "Academic Years", render: (id) => <AcademicYearsTab institutionId={id} /> },
      ]} />
  );
}
