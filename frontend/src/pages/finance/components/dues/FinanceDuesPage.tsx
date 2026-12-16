/** Pending Dues & Defaulters (F2 /finance/dues): aging bucket cards, filter
 * bar, defaulters table with Collect Now / Send Reminder / Promise-to-Pay actions. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { financeService, type DefaulterRow } from "@/services/financeService";
import { AGING_BUCKETS } from "../finance-helpers";
import { AgingBuckets } from "./AgingBuckets";
import { DuesFilters } from "./DuesFilters";
import { DefaultersTable } from "./DefaultersTable";

export function FinanceDuesPage({ iid }: { iid: number }) {
  const qc = useQueryClient();
  const [activeBucket, setActiveBucket] = useState<typeof AGING_BUCKETS[number]["key"]>("all");
  const [batchFilter, setBatchFilter] = useState("");
  const [headFilter, setHeadFilter] = useState("");
  const [hostelHoldFilter, setHostelHoldFilter] = useState<boolean | null>(null);
  const [examHoldFilter, setExamHoldFilter] = useState<boolean | null>(null);

  const query = useQuery({
    queryKey: ["finance-dues", iid],
    queryFn: () => financeService.dues(iid),
  });

  const rows = query.data ?? [];

  const filteredRows = rows.filter((r) => {
    if (batchFilter && r.department !== batchFilter) return false;
    if (headFilter) return false; // placeholder — needs per-head data in F3
    if (hostelHoldFilter !== null && r.hostel_hold !== hostelHoldFilter) return false;
    if (examHoldFilter !== null && r.exam_hold !== examHoldFilter) return false;
    return true;
  });

  const onCollectNow = (studentId: number) => {
    const url = new URL(`/finance/collection`, window.location.origin);
    url.searchParams.set("studentId", String(studentId));
    window.location.href = url.toString();
  };

  const refresh = () => void qc.invalidateQueries({ queryKey: ["finance-dues", iid] });

  return (
    <div className="space-y-4">
      <AgingBuckets rows={rows} active={activeBucket} onPick={setActiveBucket} />
      <DuesFilters
        rows={rows}
        onBatchChange={setBatchFilter}
        onHeadChange={setHeadFilter}
        onHostelHoldChange={setHostelHoldFilter}
        onExamHoldChange={setExamHoldFilter}
      />
      {query.isLoading ? (
        <CampusOsLoading label="Loading defaulters…" />
      ) : (
        <DefaultersTable
          iid={iid}
          activeBucket={activeBucket}
          rows={filteredRows}
          onCollectNow={onCollectNow}
        />
      )}
    </div>
  );
}