/** /parent/academics: attendance, timetable, coursework and leave for the selected child. */
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ParentPageShell } from "./components/ParentPageShell";
import { AttendanceTab } from "./components/AttendanceTab";
import { TimetableTab } from "./components/TimetableTab";
import { CoursesTab } from "./components/CoursesTab";
import { LeaveTab } from "./components/LeaveTab";

export default function ParentAcademics() {
  return (
    <ParentPageShell title="Attendance & Academics" subtitle="Attendance, timetable, coursework and leave.">
      {(child) => (
        <Tabs defaultValue="attendance">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="attendance">Attendance Monitor</TabsTrigger>
            <TabsTrigger value="timetable">Weekly Timetable</TabsTrigger>
            <TabsTrigger value="courses">Assignments & Progress</TabsTrigger>
            <TabsTrigger value="leave">Leave Requests</TabsTrigger>
          </TabsList>
          <TabsContent value="attendance" className="mt-4"><AttendanceTab child={child} /></TabsContent>
          <TabsContent value="timetable" className="mt-4"><TimetableTab child={child} /></TabsContent>
          <TabsContent value="courses" className="mt-4"><CoursesTab child={child} /></TabsContent>
          <TabsContent value="leave" className="mt-4"><LeaveTab child={child} /></TabsContent>
        </Tabs>
      )}
    </ParentPageShell>
  );
}
