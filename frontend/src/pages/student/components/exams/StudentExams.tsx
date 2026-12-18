/** /student/exams: timetable, hall ticket, results with marksheets, and re-evaluation requests, from the campus exam endpoints. */
import { CalendarDays, CreditCard, FileText, RefreshCw } from "lucide-react";
import { usePermission } from "@/auth/rbac/usePermission";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspace, WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { HallTicketTab } from "./HallTicketTab";
import { ReevaluationTab } from "./ReevaluationTab";
import { ResultsTab } from "./ResultsTab";
import { ScheduleTab } from "./ScheduleTab";

export function StudentExams() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission="exams.schedule.view" title="Exams & Results" subtitle="Exam timetable, hall ticket, results and re-evaluation requests.">
      {ws && (
        <Tabs defaultValue="schedule" className="w-full">
          <TabsList>
            <TabsTrigger value="schedule"><CalendarDays size={16} className="mr-2" /> Schedule</TabsTrigger>
            <TabsTrigger value="hallticket"><CreditCard size={16} className="mr-2" /> Hall ticket</TabsTrigger>
            <TabsTrigger value="results"><FileText size={16} className="mr-2" /> Results</TabsTrigger>
            <TabsTrigger value="reeval"><RefreshCw size={16} className="mr-2" /> Re-evaluation</TabsTrigger>
          </TabsList>
          <TabsContent value="schedule"><ScheduleTab iid={ws.institutionId} /></TabsContent>
          <TabsContent value="hallticket"><HallTicketTab iid={ws.institutionId} /></TabsContent>
          <TabsContent value="results"><ResultsTab iid={ws.institutionId} /></TabsContent>
          <TabsContent value="reeval"><ReevaluationTab iid={ws.institutionId} /></TabsContent>
        </Tabs>
      )}
    </WorkspaceFrame>
  );
}
