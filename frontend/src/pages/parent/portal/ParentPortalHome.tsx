/** Camp-Parent home (/parent/dashboard): header and four figures, two charts, two short lists. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { BandSkeleton, CanvasHeader, DashboardCanvas, DashboardError, KpiStrip } from "@/components/analytics/DashboardCanvas";
import type { ParentPeriod } from "@/types/parent";
import { ChildSwitcherBar } from "../context/ChildSwitcherBar";
import { childKey, ParentChildProvider, useParentChild } from "../context/ParentChildContext";
import { DashboardActions } from "../components/DashboardActions";
import { DashboardCharts } from "../components/DashboardCharts";
import { dashboardKpis } from "../components/dashboard-kpis";
import { ParentShell } from "../components/ParentShell";

const PERIODS: { value: ParentPeriod; label: string }[] = [
  { value: "week", label: "This Week" }, { value: "term", label: "This Term" }, { value: "all", label: "All Terms" },
];
const NOTE = "rounded-2xl border border-slate-200/80 bg-white p-6 text-sm text-slate-600";

function Home() {
  const { children, child, isLoading: finding } = useParentChild();
  const [period, setPeriod] = useState<ParentPeriod>("term");
  const home = useQuery({
    queryKey: ["parent-child", child ? childKey(child) : "none", "dashboard", period],
    queryFn: () => parentService.dashboard(child?.student_id, child?.institution_id, period),
    enabled: !finding && !child?.suspended,
  });
  const data = home.data;
  const ready = data && data.selected_student_id > 0;
  const study = child ? child.batches?.join(", ") || child.program || "No batch yet" : "";
  const owes = !!data && data.kpis.pending_fee_balance > 0;

  return (
    <ParentShell child={child}>
      <DashboardCanvas>
        {children.length > 1 && <ChildSwitcherBar />}
        <CanvasHeader title="Parent Portal" subtitle={child ? [child.name, study, data?.academic_year].filter(Boolean).join(" • ") : "Your children"}
          range={period} onRangeChange={setPeriod} rangeOptions={PERIODS}
          cta={ready ? (owes ? { label: "Pay Pending Fees", to: "/parent/fees" } : { label: "Book PTM", to: "/parent/communication?tab=ptm" }) : undefined} />
        {child?.suspended && <p className={NOTE}>{child.institution_name} is suspended, so its records are not available right now.</p>}
        {home.isError && <DashboardError what="your dashboard" error={home.error} onRetry={() => void home.refetch()} />}
        {data && data.children.length === 0 && (
          <p className={NOTE}>No student is linked to your account yet. Ask the campus office to link your child, or create a Camp ID on <Link to="/parent/profile" className="underline">your profile</Link>.</p>
        )}
        {(finding || home.isLoading) && <><KpiStrip items={[]} /><BandSkeleton /></>}
        {ready && (
          <>
            <KpiStrip items={dashboardKpis(data)} />
            <p className="-mt-3 text-xs text-slate-500">The period buttons change the attendance figure. Subject and term charts show everything published.</p>
            <DashboardCharts data={data} />
            <DashboardActions data={data} />
          </>
        )}
      </DashboardCanvas>
    </ParentShell>
  );
}

export default function ParentPortalHome() {
  return (
    <ParentChildProvider>
      <Home />
    </ParentChildProvider>
  );
}
