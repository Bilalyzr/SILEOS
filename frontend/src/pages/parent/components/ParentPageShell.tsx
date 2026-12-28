/** Frame of a /parent page. The body is remounted per child, so drawers, forms and filters never carry over. */
import { Fragment, type ReactNode } from "react";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { WorkspacePageLayout } from "@/components/shared/WorkspacePageLayout";
import type { ParentChild } from "@/types/parent";
import { childKey, ParentChildProvider, useParentChild } from "../context/ParentChildContext";
import { ChildSwitcherBar } from "../context/ChildSwitcherBar";
import { Note, Skeleton } from "./parts";

interface PageProps {
  title: string;
  subtitle: string;
  module?: keyof ParentChild["modules"];
  children: (child: ParentChild) => ReactNode;
}

function Body({ title, subtitle, module, children }: PageProps) {
  const { child, isLoading, isError, retry } = useParentChild();
  let content: ReactNode;
  if (isLoading) content = <Skeleton />;
  else if (isError) content = <CampusOsError message="Could not load your children." retry={retry} />;
  else if (!child) content = <Note>No student is linked to your account yet. Ask the campus office to link your child.</Note>;
  else if (child.suspended) content = <Note>{child.institution_name} is suspended, so its records are not available right now.</Note>;
  else if (module && !child.modules[module]) content = <Note>{child.institution_name} has not switched this section on.</Note>;
  else content = <Fragment key={childKey(child)}>{children(child)}</Fragment>;
  return (
    <CampusWorkspaceShell role="parent" institutionId={child?.institution_id ?? 0} institutionName={child?.institution_name ?? "Campus"}>
      <WorkspacePageLayout title={title} subtitle={subtitle}>
        <ChildSwitcherBar />
        {content}
      </WorkspacePageLayout>
    </CampusWorkspaceShell>
  );
}

export function ParentPageShell(props: PageProps) {
  return (
    <ParentChildProvider>
      <Body {...props} />
    </ParentChildProvider>
  );
}
