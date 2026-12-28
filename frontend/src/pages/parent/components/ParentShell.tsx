/** The parent's workspace shell: Hostel & Transport leaves the menu when the child's campus has neither. */
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import type { ParentChild } from "@/types/parent";

export function ParentShell({ child, children }: { child?: ParentChild; children: React.ReactNode }) {
  const neither = !!child?.modules && !child.modules.hostel && !child.modules.transport;
  return (
    <CampusWorkspaceShell role="parent" hidden={neither ? ["/parent/safety"] : undefined}
      institutionId={child?.institution_id ?? 0} institutionName={child?.institution_name ?? "Campus"}>
      {children}
    </CampusWorkspaceShell>
  );
}
