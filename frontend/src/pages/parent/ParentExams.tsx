/** /parent/exams: schedule and readiness, report cards, analytics and mentor remarks. */
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ParentPageShell } from "./components/ParentPageShell";
import { ScheduleTab } from "./components/ScheduleTab";
import { ReportCardsTab } from "./components/ReportCardsTab";
import { AnalyticsTab } from "./components/AnalyticsTab";
import { MentoringTab } from "./components/MentoringTab";

export default function ParentExams() {
  return (
    <ParentPageShell title="Exams, Results & Progress" subtitle="Hall ticket readiness, report cards and mentor notes." module="exams">
      {(child) => (
        <Tabs defaultValue="schedule">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="schedule">Exam Schedule</TabsTrigger>
            <TabsTrigger value="cards">Report Cards</TabsTrigger>
            <TabsTrigger value="analytics">Performance Analytics</TabsTrigger>
            <TabsTrigger value="mentoring">Mentor Remarks</TabsTrigger>
          </TabsList>
          <TabsContent value="schedule" className="mt-4"><ScheduleTab child={child} /></TabsContent>
          <TabsContent value="cards" className="mt-4"><ReportCardsTab child={child} /></TabsContent>
          <TabsContent value="analytics" className="mt-4"><AnalyticsTab child={child} /></TabsContent>
          <TabsContent value="mentoring" className="mt-4"><MentoringTab child={child} /></TabsContent>
        </Tabs>
      )}
    </ParentPageShell>
  );
}
