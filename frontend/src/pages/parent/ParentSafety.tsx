/** /parent/safety: hostel and commute safety for the selected child. */
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HostelTab } from "./components/HostelTab";
import { ParentPageShell } from "./components/ParentPageShell";
import { TransportTab } from "./components/TransportTab";

export default function ParentSafety() {
  return (
    <ParentPageShell title="Hostel & Transport Safety" subtitle="Gate pass consent, roll call and the school commute.">
      {(child) => (
        <Tabs defaultValue="hostel">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="hostel">Hostel Safety & Gate Pass Consent</TabsTrigger>
            <TabsTrigger value="transport">Transport & Commute Safety</TabsTrigger>
          </TabsList>
          <TabsContent value="hostel" className="mt-4"><HostelTab child={child} /></TabsContent>
          <TabsContent value="transport" className="mt-4"><TransportTab child={child} /></TabsContent>
        </Tabs>
      )}
    </ParentPageShell>
  );
}
