/** /teacher/batches — 2-tab workspace: assigned batches & roster, batch notices. */
import { useModuleEnabled } from "@/auth/rbac/usePermission";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { batchKeys, fetchBatches, fetchCourses, fetchNotices } from "./batches-api";
import { NoticesTab } from "./NoticesTab";
import { RosterTab } from "./RosterTab";

const TABS = [{ key: "roster", label: "Batches & Roster" }, { key: "notices", label: "Batch Notices" }] as const;
type TabKey = (typeof TABS)[number]["key"];

export function TeacherBatches() {
  const { ws, loading } = useWorkspace();
  const iid = ws?.institutionId ?? 0;
  const on = iid > 0;
  const [tab, setTab] = useState<TabKey>("roster");
  const noticesOn = useModuleEnabled("NOTICES");
  const batches = useQuery({ queryKey: batchKeys.batches(iid), queryFn: () => fetchBatches(iid), enabled: on });
  const notices = useQuery({ queryKey: batchKeys.notices(iid), queryFn: () => fetchNotices(iid), enabled: on && tab === "notices" });
  const courses = useQuery({ queryKey: ["teacher-courses", iid], queryFn: () => fetchCourses(iid), enabled: on && tab === "notices" });

  if (loading || !on || batches.isLoading) return <CampusOsLoading label="Loading your batches" />;
  if (batches.isError) return <CampusOsError message={errorMessage(batches.error, "Your batches could not be loaded.")} retry={() => void batches.refetch()} />;
  const list = batches.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Batch workspace">
        {TABS.filter((t) => noticesOn || t.key !== "notices").map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`rounded-pill px-4 py-1.5 text-sm font-medium transition ${tab === t.key ? "bg-ink-900 text-white" : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "roster" || !noticesOn ? <RosterTab iid={iid} batches={list} /> : notices.isError ? (
        <CampusOsError message={errorMessage(notices.error, "Notices could not be loaded.")} retry={() => void notices.refetch()} />
      ) : notices.isLoading ? <CampusOsLoading label="Loading notices" /> : (
        <NoticesTab iid={iid} batches={list} courses={courses.data ?? []} notices={notices.data ?? []} />
      )}
    </div>
  );
}
