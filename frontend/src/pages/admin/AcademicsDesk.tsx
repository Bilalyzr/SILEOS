/** /academics/desk: master timetable, course catalog and syllabus, attendance and condonation, academic calendar. */
import { DeskPage } from "./components/shared/DeskPage";
import { TimetableTab } from "./components/academics/TimetableTab";
import { CatalogTab } from "./components/academics/CatalogTab";
import { AttendanceTab } from "./components/academics/AttendanceTab";
import { CalendarTab } from "./components/academics/CalendarTab";

export default function AcademicsDesk() {
  return (
    <DeskPage
      permission="academics.timetable.manage" title="Academics"
      subtitle="One conflict-free timetable, the course catalog, attendance with condonation, and the calendar everyone follows."
      tabs={[
        { key: "timetable", label: "Master Timetable", render: (id) => <TimetableTab institutionId={id} /> },
        { key: "catalog", label: "Course Catalog & Syllabus", render: (id) => <CatalogTab institutionId={id} /> },
        { key: "attendance", label: "Attendance & Condonation", render: (id) => <AttendanceTab institutionId={id} /> },
        { key: "calendar", label: "Academic Calendar", render: (id) => <CalendarTab institutionId={id} /> },
      ]}
    />
  );
}
