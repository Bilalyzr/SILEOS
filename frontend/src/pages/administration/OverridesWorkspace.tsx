/** /administration/overrides */
import { OverrideDesk } from "./components/OverrideDesk";
import { SnapshotsTab } from "./components/SnapshotsTab";
import { TabbedFrame } from "./components/TabbedFrame";

export function OverridesWorkspace() {
  return (
    <TabbedFrame title="Critical Overrides & Data Recovery" subtitle="Audited, two-step actions for when the normal rules must be set aside."
      permission="administration.trust.manage" campusPicker={false}
      tabs={[
        { key: "desk", label: "Override Desk", render: () => <OverrideDesk /> },
        { key: "snapshots", label: "Data Snapshots & Backups", render: () => <SnapshotsTab /> },
      ]} />
  );
}
