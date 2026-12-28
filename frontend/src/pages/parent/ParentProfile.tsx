/** /parent/profile: the guardian and family page. It works even before any child is linked. */
import { WorkspacePageLayout } from "@/components/shared/WorkspacePageLayout";
import { ChildSwitcherBar } from "./context/ChildSwitcherBar";
import { ParentChildProvider, useParentChild } from "./context/ParentChildContext";
import { AuthorizedPickupCard } from "./components/AuthorizedPickupCard";
import { CampIdsCard } from "./components/CampIdsCard";
import { GuardianProfileCard } from "./components/GuardianProfileCard";
import { LinkedChildrenCard } from "./components/LinkedChildrenCard";
import { ParentShell } from "./components/ParentShell";
import { ParentSecurityPrefsCard } from "./components/ParentSecurityPrefsCard";

function Body() {
  const { children, child, select } = useParentChild();
  return (
    <ParentShell child={child}>
      <WorkspacePageLayout title="Guardian Profile & Family" subtitle="Your details, your children and your account.">
        <GuardianProfileCard linked={children} />
        <LinkedChildrenCard linked={children} onView={select} />
        {child && !child.suspended && (
          <>
            <ChildSwitcherBar />
            <AuthorizedPickupCard key={`${child.student_id}-${child.institution_id}`} child={child} />
          </>
        )}
        <CampIdsCard />
        <ParentSecurityPrefsCard />
      </WorkspacePageLayout>
    </ParentShell>
  );
}

export default function ParentProfile() {
  return (
    <ParentChildProvider>
      <Body />
    </ParentChildProvider>
  );
}
