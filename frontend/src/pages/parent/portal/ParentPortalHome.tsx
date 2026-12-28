/** Camp-Parent home (/parent/dashboard): child switcher, four numbers, pending actions and today. */
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { parentService } from "@/api/parent";
import { childKey, ParentChildProvider, useParentChild } from "../context/ParentChildContext";
import { ChildSwitcherBar } from "../context/ChildSwitcherBar";
import { ParentLists } from "./ParentLists";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

function Home() {
  const { child, isLoading: finding } = useParentChild();
  const home = useQuery({
    queryKey: ["parent-child", child ? childKey(child) : "none", "dashboard"],
    queryFn: () => parentService.dashboard(child?.student_id, child?.institution_id),
    enabled: !finding && !child?.suspended,
  });
  const data = home.data;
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
    <CampusWorkspaceShell role="parent" institutionId={child?.institution_id ?? 0} institutionName={child?.institution_name ?? "Campus"}>
      <div className="space-y-5">
        <h1 className="text-2xl font-bold text-[#0F172A]">{child ? child.name : "My children"}</h1>
        <ChildSwitcherBar />
        {child?.suspended && <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">{child.institution_name} is suspended, so its records are not available right now.</p>}
        {(finding || home.isLoading) && <p className="text-sm text-slate-500">Loading your dashboard…</p>}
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
          Pay fees on the <Link to="/parent/fees" className="font-semibold text-[#EA580C] underline">fees page</Link>. Add a child's Camp ID on the{" "}
          <Link to="/institutions" className="font-semibold text-[#EA580C] underline">campus page</Link>.
        </p>
      </div>
    </CampusWorkspaceShell>
  );
}

export default function ParentPortalHome() {
  return (
    <ParentChildProvider>
      <Home />
    </ParentChildProvider>
  );
}
