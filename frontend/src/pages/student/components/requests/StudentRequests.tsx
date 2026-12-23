/** /student/requests: campus announcements (pilot announcements) and the certificate / service desk. */
import { useModuleEnabled } from "@/auth/rbac/usePermission";
import { Bell, FileText } from "lucide-react";
import { usePermission } from "@/auth/rbac/usePermission";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspace, WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { NoticesTab } from "./NoticesTab";
import { ServiceRequestsTab } from "./ServiceRequestsTab";

export function StudentRequests() {
  const noticesOn = useModuleEnabled("NOTICES");
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  const institutionId = ws?.institutionId;
  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      permission="services.requests.view"
      title="Notices & Requests"
      subtitle="Campus announcements and official service requests."
    >
      {institutionId ? (
        <Tabs key={String(noticesOn)} defaultValue={noticesOn ? "notices" : "requests"} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            {noticesOn ? <TabsTrigger value="notices"><Bell size={16} className="mr-2" /> Campus Notices</TabsTrigger> : null}
            <TabsTrigger value="requests"><FileText size={16} className="mr-2" /> Certificates & Service Desk</TabsTrigger>
          </TabsList>
          {noticesOn ? <TabsContent value="notices" className="mt-4"><NoticesTab institutionId={institutionId} /></TabsContent> : null}
          <TabsContent value="requests" className="mt-4"><ServiceRequestsTab institutionId={institutionId} /></TabsContent>
        </Tabs>
      ) : null}
    </WorkspaceFrame>
  );
}
