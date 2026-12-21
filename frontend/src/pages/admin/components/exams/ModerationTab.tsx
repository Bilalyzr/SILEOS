import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { ModerationSheet, SheetState } from "@/types/campus-academics";
import { PublishConfirm } from "./PublishConfirm";
import { SheetDrawer } from "./SheetDrawer";
import { CycleSelect, useCycles } from "./useCycles";

const STATE: Record<SheetState, { status: string; label: string }> = {
  NOT_STARTED: { status: "pending", label: "Not started" }, DRAFT: { status: "open", label: "Draft" },
  SUBMITTED_LOCKED: { status: "pending", label: "Submitted · locked" }, APPROVED: { status: "approved", label: "Approved" },
};

export function ModerationTab({ institutionId }: { institutionId: number }) {
  const { cycles, current, setPicked } = useCycles(institutionId);
  const [open, setOpen] = React.useState<number | null>(null);
  const [confirm, setConfirm] = React.useState(false);
  const query = useQuery({ queryKey: ["desk-moderation", institutionId, current?.id], queryFn: () => campusAcademics.moderation(institutionId, current!.id), enabled: !!current });
  const m = query.data;
  const columns: DataTableColumn<ModerationSheet>[] = [
    { key: "course", header: "Course" }, { key: "batch", header: "Batch" },
    { key: "state", header: "Sheet", searchValue: (s) => STATE[s.state].label, render: (s) => <StatusBadge status={STATE[s.state].status} label={STATE[s.state].label} /> },
    { key: "entered", header: "Marks entered", searchValue: () => "", render: (s) => <span className="tabular-nums">{s.entered} / {s.students}</span> },
    { key: "pass_pct", header: "Pass %", searchValue: () => "", render: (s) => <span className="tabular-nums">{s.entered ? `${s.pass_pct}%` : "—"}</span> },
    { key: "average", header: "Average", searchValue: () => "", render: (s) => <span className="tabular-nums">{s.entered ? s.average : "—"}</span> },
  ];
  if (query.isError) return <CampusOsError message="The moderation list could not be loaded." retry={() => void query.refetch()} />;
  const published = current?.status === "PUBLISHED";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <CycleSelect cycles={cycles} current={current} onPick={setPicked} />
        {m ? <p className="text-sm text-ink-600" data-testid="approved-count"><b className="tabular-nums">{m.approved}</b> of <b className="tabular-nums">{m.total}</b> sheets approved</p> : null}
        <PermissionGate permission="exams.results.publish">
          <Button className="ml-auto" disabled={!m || !m.all_approved || m.total === 0 || published} onClick={() => setConfirm(true)}>{published ? "Results published" : "Publish Exam Results"}</Button>
        </PermissionGate>
      </div>
      <DataTable<ModerationSheet> columns={columns} rows={m?.sheets ?? []} loading={query.isLoading} rowKey={(s) => s.paper_id} onRowClick={(s) => setOpen(s.paper_id)} searchKeys={["course", "batch"]} searchPlaceholder="Search sheets…" emptyTitle="No marks sheets" emptyDescription="Schedule exams in this cycle; each course and batch gets a sheet." />
      {current ? <SheetDrawer institutionId={institutionId} paperId={open} cycleId={current.id} onClose={() => setOpen(null)} /> : null}
      {current ? <PublishConfirm institutionId={institutionId} cycleId={current.id} open={confirm} onClose={() => setConfirm(false)} /> : null}
    </div>
  );
}
