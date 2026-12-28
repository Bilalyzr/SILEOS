/** Two clearances side by side: attendance and fees. */
import { Link } from "react-router-dom";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import type { ExamReadiness } from "@/types/parent";
import { inr } from "./parts";

function Gate({ title, ok, detail }: { title: string; ok: boolean; detail: string }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <p className="flex items-center justify-between gap-2 text-sm font-semibold text-[#0F172A]">
        {title}
        <StatusBadge status={ok ? "approved" : "rejected"} label={ok ? "Cleared" : "Blocked"} />
      </p>
      <p className="mt-1 text-xs tabular-nums text-slate-500">{detail}</p>
    </div>
  );
}

export function ReadinessCard({ data }: { data: ExamReadiness }) {
  const otherDues = data.total_owed > data.balance_due;
  return (
    <section aria-label="Hall ticket readiness" className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="text-base font-semibold text-[#0F172A]">
        Hall ticket readiness{data.cycle ? ` · ${data.cycle}` : ""}: {data.eligible ? "Ready" : "Not ready"}
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Gate title="Attendance Eligibility" ok={data.attendance_cleared} detail={`Attendance ${data.attendance_pct}%`} />
        <Gate title="Finance Fee Clearance" ok={data.finance_cleared} detail={data.finance_cleared ? "No blocking dues" : `${inr.format(data.balance_due)} due`} />
      </div>
      {otherDues && (
        <p className="mt-2 text-xs text-amber-700">{inr.format(data.total_owed)} is still owed across all fee accounts.</p>
      )}
      {!data.finance_cleared && (
        <Button asChild className="mt-3">
          <Link to="/institutions">Clear Pending Fees →</Link>
        </Button>
      )}
    </section>
  );
}
