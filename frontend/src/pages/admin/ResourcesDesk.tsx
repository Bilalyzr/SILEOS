/** /resources/desk: facilities and booking approvals, the library desk, and the notice publisher. */
import { useModuleEnabled } from "@/auth/rbac/usePermission";
import { DeskPage } from "./components/shared/DeskPage";
import { FacilitiesTab } from "./components/resources/FacilitiesTab";
import { LibraryTab } from "./components/resources/LibraryTab";
import { NoticesTab } from "./components/notices/NoticesTab";

export default function ResourcesDesk() {
  const library = useModuleEnabled("LIBRARY");
  const notices = useModuleEnabled("NOTICES");
  const off = [library ? "" : "library", notices ? "" : "notices"];
  return (
    <DeskPage
      permission="resources.bookings.manage" title="Resources & Communications"
      subtitle="Rooms and bookings, the library desk, and notices to the whole campus."
      tabs={[
        { key: "facilities", label: "Facilities & Bookings", render: (id: number) => <FacilitiesTab institutionId={id} /> },
        { key: "library", label: "Library Desk", render: (id: number) => <LibraryTab institutionId={id} /> },
        { key: "notices", label: "Notices & Circulars", render: (id: number) => <NoticesTab institutionId={id} /> },
      ].filter((tab) => !off.includes(tab.key))}
    />
  );
}
