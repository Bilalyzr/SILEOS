/** /staff/desk: staff directory and onboarding, faculty workload and allocation, leave and substitute approvals. */
import { DeskPage } from "./components/shared/DeskPage";
import { StaffDirectoryTab } from "./components/staff/StaffDirectoryTab";
import { WorkloadTab } from "./components/staff/WorkloadTab";
import { LeavesTab } from "./components/staff/LeavesTab";

export default function StaffDesk() {
  return (
    <DeskPage
      permission="staff.directory.view" title="Staff & Faculty HR"
      subtitle="Onboard staff, balance teaching loads and decide leave with substitutes already on the timetable."
      tabs={[
        { key: "directory", label: "Staff Directory & Onboarding", render: (id) => <StaffDirectoryTab institutionId={id} /> },
        { key: "workload", label: "Faculty Workload & Allocation", render: (id) => <WorkloadTab institutionId={id} /> },
        { key: "leaves", label: "Leave & Substitute Approvals", render: (id) => <LeavesTab institutionId={id} /> },
      ]}
    />
  );
}
