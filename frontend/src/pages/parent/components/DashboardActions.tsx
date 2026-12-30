/** Band 3: up to five things to do, and up to five recent happenings. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { parentService } from "@/api/parent";
import { ActionStripCard } from "@/components/analytics/DashboardCanvas";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { Button } from "@/components/ui/button";
import type { ParentAction, ParentDashboardData } from "@/types/parent";

const PAGE: Record<string, string> = {
  GATE_PASS: "/parent/safety", FEES_OVERDUE: "/parent/fees", FEES_DUE: "/parent/fees", PTM: "/parent/communication?tab=ptm",
  URGENT_NOTICE: "/parent/communication", ATTENDANCE: "/parent/academics", ROLL_CALL: "/parent/safety", BUS: "/parent/safety",
  GRADE: "/parent/academics", NOTICE: "/parent/communication",
};

const open = (a: ParentAction) => <Link to={PAGE[a.type] ?? "/parent/dashboard"} className="text-xs font-medium text-[#EA580C] underline">Open</Link>;

export function DashboardActions({ data }: { data: ParentDashboardData }) {
  const client = useQueryClient();
  const [verifying, setVerifying] = useState<ParentAction | null>(null);
  const consent = useMutation({
    mutationFn: (passId: number) => parentService.consent(data.selected_student_id, passId, "VERIFIED", "", data.institution_id),
    onSettled: () => { setVerifying(null); void client.invalidateQueries({ queryKey: ["parent-child"] }); },
  });
  const rows = (list: ParentAction[], prefix: string) => list.map((a, i) => ({
    id: `${prefix}-${a.type}-${a.ref_id}-${i}`, primary: a.title, secondary: a.detail,
    action: a.type === "GATE_PASS" ? <Button size="sm" onClick={() => setVerifying(a)}>Verify</Button> : open(a),
  }));
  return (
    <div className="space-y-2">
      {consent.isError && <p role="alert" className="text-sm text-red-600">{errorMessage(consent.error, "Could not record your consent.")}</p>}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2 lg:[&>*:last-child]:col-span-2">
        <ActionStripCard title="Pending Parent Actions" items={rows(data.pending_actions, "todo")} emptyMessage="Nothing is waiting for you."
          viewAllTo={PAGE[data.pending_actions[0]?.type ?? ""] ?? "/parent/communication"} />
        <ActionStripCard title="Today's Schedule" emptyMessage="No classes or due work today." viewAllTo="/parent/academics"
          items={(data.today ?? []).map((t, i) => ({ id: `today-${i}`, primary: t.title, secondary: [t.time, t.detail].filter(Boolean).join(" · ") }))} />
        <ActionStripCard title="Recent Activity & Campus Updates" items={rows(data.recent ?? [], "recent")} emptyMessage="Nothing recent."
          viewAllTo="/parent/communication" />
      </div>
      <ConfirmModal open={!!verifying} title="Give your consent?" message={`${verifying?.detail ?? ""}. You are confirming your child may go.`}
        confirmLabel="Verify & Approve" pending={consent.isPending} onConfirm={() => verifying && consent.mutate(verifying.ref_id)} onCancel={() => setVerifying(null)} />
    </div>
  );
}
