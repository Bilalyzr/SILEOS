/** /teacher/profile — profile & workload, and leave with substitute handover. */
import { useState } from "react";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { LeaveTab } from "./LeaveTab";
import { ProfileTab } from "./ProfileTab";

const TABS = [{ key: "profile", label: "Profile & Workload" }, { key: "leave", label: "My Leave & Substitute Handover" }] as const;
type TabKey = (typeof TABS)[number]["key"];

export function TeacherProfile() {
  const { ws, loading } = useWorkspace();
  const iid = ws?.institutionId ?? 0;
  const [tab, setTab] = useState<TabKey>("profile");
  if (loading || iid <= 0) return <CampusOsLoading label="Loading your profile" />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Profile">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`rounded-pill px-4 py-1.5 text-sm font-medium transition ${tab === t.key ? "bg-ink-900 text-white" : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "profile" ? <ProfileTab iid={iid} /> : <LeaveTab iid={iid} />}
    </div>
  );
}
