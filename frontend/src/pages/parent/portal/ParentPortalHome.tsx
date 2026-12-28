/** Camp-Parent home (/parent/dashboard): child switcher, four numbers, pending actions and today. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { parentService } from "@/api/parent";
import { ParentLists } from "./ParentLists";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export default function ParentPortalHome() {
  const [pick, setPick] = useState<{ student: number; institution: number }>();
  const home = useQuery({
    queryKey: ["parent-dashboard", pick?.student, pick?.institution],
    queryFn: () => parentService.dashboard(pick?.student, pick?.institution),
  });
  const data = home.data;
  const selected = data?.children.find((c) => c.student_id === data.selected_student_id && c.institution_id === data.institution_id);
  const score = data?.kpis.latest_score;
  const kpis = data
    ? [
        ["Attendance", data.kpis.attendance_recorded ? `${data.kpis.attendance_percent}%` : "Not recorded"],
        [score?.kind === "CGPA" ? "Latest CGPA" : "Latest exam average", score?.kind === "NONE" ? "No results" : `${score?.value}${score?.kind === "PERCENT" ? "%" : ""}`],
        ["Fees to pay", inr.format(data.kpis.pending_fee_balance)],
        ["Urgent alerts", String(data.kpis.urgent_alerts)],
      ]
    : [];

  return (
    <CampusWorkspaceShell role="parent" institutionId={data?.institution_id ?? 0} institutionName={selected?.institution_name ?? "Campus"}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-[#0F172A]">{selected ? selected.name : "My children"}</h1>
          {data && data.children.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a child">
              {data.children.map((c) => (
                <button
                  key={`${c.student_id}-${c.institution_id}`}
                  type="button"
                  disabled={c.suspended}
                  aria-pressed={c === selected}
                  onClick={() => setPick({ student: c.student_id, institution: c.institution_id })}
                  className="rounded-full border border-slate-200 px-4 py-1.5 text-sm aria-pressed:border-[#EA580C] aria-pressed:bg-orange-50 disabled:opacity-50"
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>
        {home.isLoading && <p className="text-sm text-slate-500">Loading your dashboard…</p>}
        {home.isError && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Your dashboard could not be loaded.{" "}
            <button type="button" className="font-semibold underline" onClick={() => void home.refetch()}>Try again</button>
          </p>
        )}
        {data && data.children.length === 0 && (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No student is linked to your account yet. Ask the campus office to link your child.
          </p>
        )}
        {data && data.selected_student_id > 0 && (
          <>
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {kpis.map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <dt className="text-xs font-medium text-slate-500">{label}</dt>
                  <dd className="mt-1 text-xl font-bold text-[#0F172A]">{value}</dd>
                </div>
              ))}
            </dl>
            <ParentLists data={data} />
          </>
        )}
        <p className="text-sm text-slate-500">
          Fee payments and adding a child's Camp ID are on the{" "}
          <Link to="/institutions" className="font-semibold text-[#EA580C] underline">campus page</Link>.
        </p>
      </div>
    </CampusWorkspaceShell>
  );
}
