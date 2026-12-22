import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusOps } from "@/api/campus-admin-ops";
import { campusImpersonationService } from "@/services/impersonationService";
import { useAuthStore } from "@/store/auth";
import { CAMPUS_LANDING_ROUTE } from "@/auth/rbac/usePermission";
import { normalizeCampusRole } from "@/config/roles";
import type { ViewAsAccount, ViewAsSession } from "@/types/campus-ops";
import { Section, notify } from "../shared/kit";

const LABEL: Record<string, string> = { student: "Student", teacher: "Teacher", finance: "Finance", warden: "Hostel warden", manager: "Transport manager", transport: "Transport" };
const stamp = (v: string | null) => (v ? new Date(v).toLocaleString() : "—");

/** View as: open a 30-minute session as anyone on this campus (never another admin). Full write, audited. */
export function ViewAsTab({ institutionId }: { institutionId: number }) {
  const navigate = useNavigate();
  const startSession = useAuthStore((s) => s.startCampusImpersonation);
  const [target, setTarget] = React.useState<ViewAsAccount | null>(null);
  const [busy, setBusy] = React.useState(false);
  const accounts = useQuery({ queryKey: ["view-as", institutionId], queryFn: () => campusOps.viewAsAccounts(institutionId) });
  const sessions = useQuery({ queryKey: ["view-as-sessions", institutionId], queryFn: () => campusOps.viewAsSessions(institutionId) });

  const open = async () => {
    if (!target || busy) return;
    setBusy(true);
    try {
      const res = await campusImpersonationService.start(target.user_id);
      await startSession({ id: res.target.id, display_name: res.target.display_name, role: res.target.role, email: res.target.email }, res.access_token);
      setTarget(null);
      notify.ok(`Viewing Campus OS as ${res.target.display_name}`);
      navigate(CAMPUS_LANDING_ROUTE[normalizeCampusRole(res.target.role)] ?? "/institutions");
    } catch (e: unknown) {
      notify.fail(e);
    } finally {
      setBusy(false);
    }
  };

  const columns: DataTableColumn<ViewAsAccount>[] = [
    { key: "name", header: "Name" },
    { key: "role", header: "Role", render: (r) => LABEL[r.role] ?? r.role },
    { key: "detail", header: "Batch / Department", render: (r) => r.detail || "—" },
    { key: "email", header: "Email" },
    { key: "act", header: "", searchValue: () => "", render: (r) => (
      <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setTarget(r); }}>View as</Button>
    ) },
  ];
  const sessionCols: DataTableColumn<ViewAsSession>[] = [
    { key: "admin", header: "Opened by" },
    { key: "target", header: "Viewed as", render: (r) => `${r.target} (${LABEL[r.target_role.replace("camp_", "")] ?? r.target_role})` },
    { key: "started_at", header: "Started", render: (r) => stamp(r.started_at) },
    { key: "ended_at", header: "Ended", render: (r) => stamp(r.ended_at) },
    { key: "open", header: "Status", render: (r) => <StatusBadge status={r.open ? "pending" : "approved"} label={r.open ? "Open" : "Closed"} /> },
  ];

  const filters: DataTableFilter<ViewAsAccount>[] = [{ key: "role", label: "Role", options: Object.entries(LABEL).filter(([k]) => k !== "transport").map(([value, label]) => ({ value, label })), predicate: (r, v) => r.role === v }];
  if (accounts.isError) return <CampusOsError message="The campus accounts could not be loaded." retry={() => void accounts.refetch()} />;
  return (
    <div className="space-y-6">
      <DataTable<ViewAsAccount> columns={columns} rows={accounts.data ?? []} loading={accounts.isLoading} rowKey={(r) => r.user_id} filters={filters} searchPlaceholder="Search by name or email" emptyTitle="No accounts match." />
      <Section title="Recent sessions">
        <DataTable<ViewAsSession> columns={sessionCols} rows={sessions.data ?? []} loading={sessions.isLoading} rowKey={(r) => r.id} emptyTitle="No sessions yet." />
      </Section>
      <GlassDialog open={!!target} onOpenChange={(o) => !o && !busy && setTarget(null)} title={target ? `View as ${target.name}` : "View as"} size="md"
        actions={<><Button variant="outline" onClick={() => setTarget(null)} disabled={busy}>Cancel</Button><Button onClick={() => void open()} disabled={busy}>{busy ? "Opening…" : "Open session"}</Button></>}>
        {target && (
          <div className="space-y-2 text-sm">
            <p>You will open a <strong>30-minute</strong> Campus OS session as <strong>{target.name}</strong> ({LABEL[target.role] ?? target.role}).</p>
            <p><strong>This session has full access: anything you do is done as {target.name}.</strong> Your own session is kept and comes back when you exit. The session is recorded.</p>
          </div>
        )}
      </GlassDialog>
    </div>
  );
}
