/** /teacher/progress — score distribution, attendance vs performance, at-risk students and mentor interventions. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { SelectBox } from "../courses/Fields";
import { AtRiskTable } from "./AtRiskTable";
import { DistributionChart, TrendChart } from "./Charts";
import { InterventionDrawer } from "./InterventionDrawer";
import { InterventionsList } from "./InterventionsList";
import { fetchAnalytics, fetchBatches, fetchInterventions, progressKeys } from "./progress-api";
import type { AtRiskStudent } from "./progress-types";

export function TeacherProgress() {
  const { ws, loading } = useWorkspace();
  const iid = ws?.institutionId ?? 0;
  const on = iid > 0;
  const [batchId, setBatchId] = useState("");
  const [logFor, setLogFor] = useState<AtRiskStudent | null>(null);
  const batches = useQuery({ queryKey: progressKeys.batches(iid), queryFn: () => fetchBatches(iid), enabled: on });
  const analytics = useQuery({ queryKey: progressKeys.analytics(iid, batchId ? Number(batchId) : null), queryFn: () => fetchAnalytics(iid, batchId ? Number(batchId) : null), enabled: on });
  const interventions = useQuery({ queryKey: progressKeys.interventions(iid), queryFn: () => fetchInterventions(iid), enabled: on });

  if (loading || !on || analytics.isLoading) return <CampusOsLoading label="Loading student progress" />;
  if (analytics.isError) return <CampusOsError message={errorMessage(analytics.error, "Student progress could not be loaded.")} retry={() => void analytics.refetch()} />;
  const data = analytics.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-60"><SelectBox aria-label="Batch" value={batchId} placeholder="All my batches" options={(batches.data ?? []).map((b) => ({ value: b.id, label: b.name }))} onChange={(e) => setBatchId(e.target.value)} /></div>
        {data ? (
          <p className="text-sm tabular-nums text-ink-600">
            {data.student_count} students · {data.scored_count} with scores
            {data.pass_fail && data.scored_count > 0 ? (
              <> · <span className="font-medium text-emerald-700">Pass {data.pass_fail.pass}</span> · <span className="font-medium text-rose-700" title={`Pass means an average of ${data.pass_fail.threshold}% or more`}>Fail {data.pass_fail.fail}</span></>
            ) : null}
          </p>
        ) : null}
      </div>
      {data ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0"><DistributionChart data={data.distribution} /></div>
          <div className="min-w-0"><TrendChart batchTrend={data.batch_trend} termTrend={data.term_trend} /></div>
        </div>
      ) : null}
      <section className="space-y-3" aria-label="At-risk students">
        <h2 className="text-base font-semibold text-ink-900">At-risk students &amp; mentor interventions</h2>
        <AtRiskTable rows={data?.at_risk ?? []} onLog={setLogFor} />
      </section>
      {interventions.isError ? <CampusOsError message={errorMessage(interventions.error, "Interventions could not be loaded.")} retry={() => void interventions.refetch()} /> : <InterventionsList iid={iid} items={interventions.data ?? []} />}
      <InterventionDrawer iid={iid} student={logFor} interventions={interventions.data ?? []} onClose={() => setLogFor(null)} />
    </div>
  );
}
