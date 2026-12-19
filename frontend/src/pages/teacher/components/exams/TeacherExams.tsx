/** /teacher/exams — 3-tab exam workspace: marks entry, schedule & invigilation, re-evaluation queue. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { fetchPapers, keys } from "./exams-api";
import { MarksTab } from "./MarksTab";
import { ReevalTab } from "./ReevalTab";
import { ScheduleTab } from "./ScheduleTab";

const TABS = [
  { key: "marks", label: "Marks Entry" },
  { key: "schedule", label: "Exam Schedule & Invigilation" },
  { key: "reeval", label: "Re-evaluation Queue" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export function TeacherExams() {
  const { ws, loading } = useWorkspace();
  const iid = ws?.institutionId ?? 0;
  const [tab, setTab] = useState<TabKey>("marks");
  const papers = useQuery({ queryKey: keys.papers(iid), queryFn: () => fetchPapers(iid), enabled: iid > 0 });

  if (loading || iid <= 0 || papers.isLoading) return <CampusOsLoading label="Loading exams" />;
  if (papers.isError) return <CampusOsError message={errorMessage(papers.error, "Your exam papers could not be loaded.")} retry={() => void papers.refetch()} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Exam workspace">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`rounded-pill px-4 py-1.5 text-sm font-medium transition ${tab === t.key ? "bg-ink-900 text-white" : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "marks" ? <MarksTab iid={iid} papers={papers.data ?? []} /> : null}
      {tab === "schedule" ? <ScheduleTab iid={iid} /> : null}
      {tab === "reeval" ? <ReevalTab iid={iid} /> : null}
    </div>
  );
}
