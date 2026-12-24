/** /administration/overrides */
import { usePermission } from "@/auth/rbac/usePermission";
import { OverrideDesk } from "./components/OverrideDesk";
import { SnapshotsTab } from "./components/SnapshotsTab";
import { TabbedFrame } from "./components/TabbedFrame";

export function OverridesWorkspace() {
  const platform = usePermission().role === "superadmin";
  return (
    <TabbedFrame title="Critical Overrides & Data Recovery" subtitle="Audited, two-step actions for when the normal rules must be set aside."
      permission="administration.trust.manage" campusPicker={false}
      tabs={[
        // overrides are a campus admin's act; a backup holds every campus, so it is the platform owner's
        platform ? { key: "snapshots", label: "Data Snapshots & Backups", render: () => <SnapshotsTab /> }
          : { key: "desk", label: "Override Desk", render: () => <OverrideDesk /> },
      ]} />
  );
}
