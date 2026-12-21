/** /resources/desk: facilities and booking approvals, the library desk, and the notice publisher. */
import { DeskPage } from "./components/shared/DeskPage";
import { FacilitiesTab } from "./components/resources/FacilitiesTab";
import { LibraryTab } from "./components/resources/LibraryTab";
import { NoticesTab } from "./components/notices/NoticesTab";

export default function ResourcesDesk() {
  return (
    <DeskPage
      permission="resources.bookings.manage" title="Resources & Communications"
      subtitle="Rooms and bookings, the library desk, and notices to the whole campus."
      tabs={[
        { key: "facilities", label: "Facilities & Bookings", render: (id) => <FacilitiesTab institutionId={id} /> },
        { key: "library", label: "Library Desk", render: (id) => <LibraryTab institutionId={id} /> },
        { key: "notices", label: "Notices & Circulars", render: (id) => <NoticesTab institutionId={id} /> },
      ]}
    />
  );
}
