import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelResident, type HostelVisitor } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { CampusOsPanel, errorMessage, formatDate, formatTime, readable } from "@/components/institutions/CampusOsPrimitives";
import { VisitorForm } from "./VisitorForm";

const stamp = (v: string | null) => (v ? `${formatDate(v)} ${formatTime(v)}` : "—");

/** Visitor log: who is on the premises now (one-click check out) and the full history. */
export function VisitorLog({ iid, residents, visitors, loading, onChanged }: { iid: number; residents: readonly HostelResident[]; visitors: readonly HostelVisitor[]; loading: boolean; onChanged: () => void }) {
  const out = useMutation({
    mutationFn: (v: HostelVisitor) => hostelApi.visitorCheckout(iid, v.id),
    onSuccess: (v) => { toast.success(`${v.visitor_name} checked out`); onChanged(); },
    onError: (cause) => toast.error(errorMessage(cause, "The visitor could not be checked out.")),
  });
  const inside = visitors.filter((v) => !v.checked_out_at);
  const columns: DataTableColumn<HostelVisitor>[] = [
    { key: "visitor_name", header: "Visitor" },
    { key: "relation", header: "Relation", render: (v) => v.relation || "—" },
    { key: "student_name", header: "Visiting", render: (v) => v.student_name ?? "—" },
    { key: "id_proof_type", header: "ID proof", render: (v) => (v.id_proof_type ? readable(v.id_proof_type) : "Not shown"), searchValue: (v) => v.id_proof_type },
    { key: "in", header: "In", render: (v) => stamp(v.checked_in_at), searchValue: (v) => v.checked_in_at },
    { key: "out", header: "Out", render: (v) => stamp(v.checked_out_at), searchValue: (v) => v.checked_out_at ?? "" },
  ];
  return (
    <div className="space-y-6">
      <PermissionGate permission="hostel.visitors.manage">
        <CampusOsPanel title="Log a visitor"><VisitorForm iid={iid} residents={residents} onLogged={onChanged} /></CampusOsPanel>
      </PermissionGate>
      <CampusOsPanel title={`On the premises now (${inside.length})`}>
        {inside.length === 0 ? <p className="text-sm text-ink-500">No visitors inside.</p> : (
          <ul className="divide-y divide-ink-900/10">
            {inside.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span><strong>{v.visitor_name}</strong>{v.relation ? ` (${v.relation})` : ""} visiting {v.student_name ?? "a resident"} since {stamp(v.checked_in_at)}</span>
                <PermissionGate permission="hostel.visitors.manage">
                  <Button size="sm" variant="outline" disabled={out.isPending} onClick={() => out.mutate(v)}>Check out</Button>
                </PermissionGate>
              </li>
            ))}
          </ul>
        )}
      </CampusOsPanel>
      <CampusOsPanel title="Visitor history">
        <DataTable<HostelVisitor> columns={columns} rows={visitors} rowKey={(v) => v.id} loading={loading} searchKeys={["visitor_name", "relation", "student_name", "id_proof_type"]} searchPlaceholder="Search visitors…" exportCsv={{ filename: "hostel-visitors" }} emptyTitle="No visitors logged" pageSize={10} />
      </CampusOsPanel>
    </div>
  );
}
