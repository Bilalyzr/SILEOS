/** /profile for a Campus admin, owner or Superadmin: identity, details, password, notifications, sign out. */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { TwoFactorSection } from "@/components/dashboard/two-factor-section";
import { usePermission } from "@/auth/rbac/usePermission";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusOps } from "@/api/campus-admin-ops";
import { PasswordCard } from "@/pages/teacher/components/profile/PasswordCard";
import { WorkspaceFrame, useWorkspace } from "@/pages/campus/workspace-helpers";
import { IdentityCard } from "./components/profile/IdentityCard";
import { MySessionsCard } from "./components/profile/MySessionsCard";
import { NotificationsCard } from "./components/profile/NotificationsCard";
import { PersonalDetailsCard } from "./components/profile/PersonalDetailsCard";
import { SessionCard } from "./components/profile/SessionCard";
import { profileKey } from "./components/profile/profileKey";

function Body({ institutionId }: { institutionId: number }) {
  const query = useQuery({ queryKey: profileKey(institutionId), queryFn: () => campusOps.profile(institutionId) });
  if (query.isError) return <CampusOsError message="Your profile could not be loaded." retry={() => void query.refetch()} />;
  if (!query.data) return <p className="text-sm text-ink-500">Loading…</p>;
  const p = query.data;
  return (
    <div className="space-y-4">
      <IdentityCard p={p} />
      <div className="grid gap-4 lg:grid-cols-2">
        <PersonalDetailsCard institutionId={institutionId} p={p} />
        <PasswordCard />
        <NotificationsCard institutionId={institutionId} p={p} />
        <SessionCard />
        {p.superadmin ? <MySessionsCard /> : null}
        {p.superadmin ? <TwoFactorSection /> : null}
        {p.superadmin ? (
          <p className="text-sm text-ink-600 lg:col-span-2">
            Platform-wide controls: <Link className="font-medium underline" to="/administration/trust-integrations?tab=maintenance">Maintenance mode</Link>,{" "}
            <Link className="font-medium underline" to="/administration/trust-integrations?tab=security">Password and session rules</Link>,{" "}
            <Link className="font-medium underline" to="/administration/overrides?tab=snapshots">Backups</Link>,{" "}
            <Link className="font-medium underline" to="/administration/audit-logs">System Audit Logs</Link>.
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default function AdminProfilePage() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission="administration.campussettings.view" title="My profile" subtitle="Your account, your campus and how you are notified.">
      {ws ? <Body institutionId={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}
