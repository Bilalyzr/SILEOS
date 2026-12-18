/** /student/courses: enrolled courses, study materials and assignments, from the real student endpoints. */
import { BookOpen, ClipboardList, FileText } from "lucide-react";
import { usePermission } from "@/auth/rbac/usePermission";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspace, WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { AssessmentDesk } from "./AssessmentDesk";
import { Assignments } from "./Assignments";
import { EnrolledCourses } from "./EnrolledCourses";
import { StudyMaterials } from "./StudyMaterials";

export function StudentCourses() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      permission="courses.courses.view"
      title="My Courses"
      subtitle="Enrolled courses, syllabus tracker, materials and assignments."
    >
      {ws && (
        <Tabs defaultValue="courses" className="w-full">
          <TabsList>
            <TabsTrigger value="courses"><BookOpen size={16} className="mr-2" /> Enrolled courses</TabsTrigger>
            <TabsTrigger value="materials"><FileText size={16} className="mr-2" /> Study materials</TabsTrigger>
            <TabsTrigger value="assignments"><ClipboardList size={16} className="mr-2" /> Assignment desk</TabsTrigger>
          </TabsList>
          <TabsContent value="courses" className="mt-4"><EnrolledCourses institutionId={ws.institutionId} /></TabsContent>
          <TabsContent value="materials" className="mt-4"><StudyMaterials institutionId={ws.institutionId} /></TabsContent>
          <TabsContent value="assignments" className="mt-4"><div className="space-y-8"><AssessmentDesk institutionId={ws.institutionId} /><section aria-label="Assignments" className="space-y-3"><h3 className="font-semibold text-ink-900">Assignments</h3><Assignments institutionId={ws.institutionId} /></section></div></TabsContent>
        </Tabs>
      )}
    </WorkspaceFrame>
  );
}
