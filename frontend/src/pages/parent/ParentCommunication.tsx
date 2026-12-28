/** /parent/communication: circulars, parent-teacher meetings and messages for the selected child. */
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Note } from "./components/parts";
import { MessagesTab } from "./components/MessagesTab";
import { NoticesTab } from "./components/NoticesTab";
import { ParentPageShell } from "./components/ParentPageShell";
import { PtmTab } from "./components/PtmTab";

export default function ParentCommunication() {
  const wanted = useSearchParams()[0].get("tab");
  const tab = wanted === "ptm" || wanted === "messages" ? wanted : "notices";
  return (
    <ParentPageShell title="Communication" subtitle="Circulars, parent-teacher meetings and messages.">
      {(child) => (
        <Tabs key={tab} defaultValue={tab}>
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="notices">Campus Notices & Circulars</TabsTrigger>
            <TabsTrigger value="ptm">Parent-Teacher Meetings</TabsTrigger>
            <TabsTrigger value="messages">Direct Messages</TabsTrigger>
          </TabsList>
          <TabsContent value="notices" className="mt-4">
            {child.modules.notices ? <NoticesTab child={child} /> : <Note>{child.institution_name} has not switched notices on.</Note>}
          </TabsContent>
          <TabsContent value="ptm" className="mt-4"><PtmTab child={child} /></TabsContent>
          <TabsContent value="messages" className="mt-4"><MessagesTab child={child} /></TabsContent>
        </Tabs>
      )}
    </ParentPageShell>
  );
}
