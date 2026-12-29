/** /guardian-desk: the campus answers parents here. Tabs follow what the role may do (same audiences as the API). */
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermission } from "@/auth/rbac/usePermission";
import { useWorkspace, WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { DeskGuardians } from "./DeskGuardians";
import { DeskMessages } from "./DeskMessages";
import { DeskSlots } from "./DeskSlots";

export default function ParentDesk() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const iid = ws?.institutionId ?? 0;
  const teaches = role === "camp_teacher";
  const manages = role === "admin";
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission="parent.desk.view"
      title="Parent desk" subtitle="Parent messages, meeting slots and what each guardian may do.">
      <Tabs defaultValue="messages">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="messages">Messages</TabsTrigger>
          {(manages || teaches) && <TabsTrigger value="slots">Meeting slots</TabsTrigger>}
          {manages && <TabsTrigger value="guardians">Guardians</TabsTrigger>}
        </TabsList>
        <TabsContent value="messages" className="mt-4"><DeskMessages iid={iid} /></TabsContent>
        {(manages || teaches) && <TabsContent value="slots" className="mt-4"><DeskSlots iid={iid} manages={manages} /></TabsContent>}
        {manages && <TabsContent value="guardians" className="mt-4"><DeskGuardians iid={iid} /></TabsContent>}
      </Tabs>
    </WorkspaceFrame>
  );
}
