/** /student/academics: weekly timetable, subject-wise attendance and leave / OD, from the real student endpoints. */
import { BookOpen, CalendarCheck, CalendarDays, CalendarRange, FileText } from "lucide-react";
import { usePermission } from "@/auth/rbac/usePermission";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspace, WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { AcademicCalendar } from "./AcademicCalendar";
import { AttendanceLogTab, AttendanceTracker } from "./AttendanceTracker";
import { LeaveSection } from "./LeaveSection";
import { WeeklyTimetable } from "./WeeklyTimetable";

export function StudentAcademics() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      permission="academics.timetable.view"
      title="My Academics"
      subtitle="Personal timetable, subject-wise attendance and leave requests."
    >
      {ws && (
        <Tabs defaultValue="timetable" className="w-full">
          <TabsList>
            <TabsTrigger value="timetable"><CalendarDays size={16} className="mr-2" /> Weekly timetable</TabsTrigger>
            <TabsTrigger value="attendance"><BookOpen size={16} className="mr-2" /> Attendance</TabsTrigger>
            <TabsTrigger value="log"><CalendarCheck size={16} className="mr-2" /> Attendance log</TabsTrigger>
            <TabsTrigger value="calendar"><CalendarRange size={16} className="mr-2" /> Academic calendar</TabsTrigger>
            <TabsTrigger value="leave"><FileText size={16} className="mr-2" /> Leave / OD</TabsTrigger>
          </TabsList>
          <TabsContent value="timetable" className="mt-4"><WeeklyTimetable institutionId={ws.institutionId} /></TabsContent>
          <TabsContent value="attendance" className="mt-4"><AttendanceTracker institutionId={ws.institutionId} /></TabsContent>
          <TabsContent value="log" className="mt-4"><AttendanceLogTab institutionId={ws.institutionId} /></TabsContent>
          <TabsContent value="calendar" className="mt-4"><AcademicCalendar institutionId={ws.institutionId} /></TabsContent>
          <TabsContent value="leave" className="mt-4"><LeaveSection institutionId={ws.institutionId} /></TabsContent>
        </Tabs>
      )}
    </WorkspaceFrame>
  );
}
