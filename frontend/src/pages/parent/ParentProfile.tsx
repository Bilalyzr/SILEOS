/** /parent/profile: the guardian and family page. It works even before any child is linked. */
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { WorkspacePageLayout } from "@/components/shared/WorkspacePageLayout";
import { ChildSwitcherBar } from "./context/ChildSwitcherBar";
import { ParentChildProvider, useParentChild } from "./context/ParentChildContext";
import { AuthorizedPickupCard } from "./components/AuthorizedPickupCard";
import { GuardianProfileCard } from "./components/GuardianProfileCard";
import { LinkedChildrenCard } from "./components/LinkedChildrenCard";
import { ParentSecurityPrefsCard } from "./components/ParentSecurityPrefsCard";

function Body() {
  const { children, child, select } = useParentChild();
  return (
    <CampusWorkspaceShell role="parent" institutionId={child?.institution_id ?? 0} institutionName={child?.institution_name ?? "Campus"}>
      <WorkspacePageLayout title="Guardian Profile & Family" subtitle="Your details, your children and your account.">
        <GuardianProfileCard linked={children} />
        <LinkedChildrenCard linked={children} onView={select} />
        {child && !child.suspended && (
          <>
            <ChildSwitcherBar />
            <AuthorizedPickupCard key={`${child.student_id}-${child.institution_id}`} child={child} />
          </>
        )}
        <ParentSecurityPrefsCard />
      </WorkspacePageLayout>
    </CampusWorkspaceShell>
  );
}

export default function ParentProfile() {
  return (
    <ParentChildProvider>
      <Body />
    </ParentChildProvider>
  );
}
