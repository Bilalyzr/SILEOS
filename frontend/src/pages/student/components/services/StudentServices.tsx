/** /student/services: the student's own hostel, transport and library, all self-scoped. */
import { Bus, Library, Building } from "lucide-react";
import { usePermission } from "@/auth/rbac/usePermission";
import { StudentHostel } from "@/pages/hostel/student/StudentHostel";
import { StudentTransport } from "@/pages/transport/components/student/StudentTransport";
import { WorkspaceFrame, useWorkspace } from "@/pages/campus/workspace-helpers";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LibraryTab } from "./LibraryTab";

export function StudentServices() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission="hostel.gatepass.view" title="Campus services" subtitle="Your hostel, transport and library in one place.">
      {ws ? (
        <Tabs defaultValue="hostel" className="w-full">
          <TabsList>
            <TabsTrigger value="hostel"><Building size={16} className="mr-2" /> Hostel</TabsTrigger>
            <TabsTrigger value="transport"><Bus size={16} className="mr-2" /> Transport</TabsTrigger>
            <TabsTrigger value="library"><Library size={16} className="mr-2" /> Library</TabsTrigger>
          </TabsList>
          <TabsContent value="hostel" className="mt-4"><StudentHostel iid={ws.institutionId} /></TabsContent>
          <TabsContent value="transport" className="mt-4"><StudentTransport iid={ws.institutionId} /></TabsContent>
          <TabsContent value="library" className="mt-4"><LibraryTab iid={ws.institutionId} /></TabsContent>
        </Tabs>
      ) : null}
    </WorkspaceFrame>
  );
}
