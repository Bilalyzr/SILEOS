/** One admin desk page: the role shell, a permission gate and a tab strip. */
import * as React from "react";
import { usePermission } from "@/auth/rbac/usePermission";
import type { PermissionKey } from "@/config/permissions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WorkspaceFrame, useWorkspace, type WorkspaceContext } from "@/pages/campus/workspace-helpers";

export interface DeskTab { key: string; label: string; render: (institutionId: number) => React.ReactNode }

export function DeskPage({ permission, title, subtitle, actions, tabs }: {
  permission: PermissionKey; title: string; subtitle: string; tabs: readonly DeskTab[];
  actions?: (ws: WorkspaceContext) => React.ReactNode;
}) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const [tab, setTab] = React.useState(tabs[0].key);
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission} title={title} subtitle={subtitle} actions={ws ? actions?.(ws) : null}>
      {ws ? (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            {tabs.map((t) => <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>)}
          </TabsList>
          {tabs.map((t) => (
            <TabsContent key={t.key} value={t.key}>{tab === t.key ? t.render(ws.institutionId) : null}</TabsContent>
          ))}
        </Tabs>
      ) : null}
    </WorkspaceFrame>
  );
}
