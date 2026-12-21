import * as React from "react";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Section } from "../shared/kit";
import { NoticeModal } from "./NoticeModal";
import { NoticesTable } from "./NoticesTable";

export function NoticesTab({ institutionId }: { institutionId: number }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="space-y-8">
      <Section title="Active notices" action={<PermissionGate permission="administration.campussettings.view"><Button size="sm" onClick={() => setOpen(true)}>Publish Notice</Button></PermissionGate>}>
        <NoticesTable institutionId={institutionId} archived={false} />
      </Section>
      <Section title="Archived notices"><NoticesTable institutionId={institutionId} archived /></Section>
      <NoticeModal institutionId={institutionId} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
