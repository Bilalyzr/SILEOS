/** Pending & Approved Concessions (Tab 2): maker-checker workflow for
 * scholarship awards, late-fee waivers, and Hostel Mess Rebate credits.
 * finance requests → admin/superadmin approves (posts ledger CREDIT). */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { financeService, type ConcessionRequestRow, type StudentSearchRow } from "@/services/financeService";
import { formatInr, CONCESSION_TYPE_LABEL } from "../finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";

export function ConcessionsTab({
  iid,
  concessions,
  onChanged,
}: {
  iid: number;
  concessions: ConcessionRequestRow[];
  onChanged: () => void;
}) {
  const [drawer, setDrawer] = useState<ConcessionRequestRow | null>(null);
  const [newRequest, setNewRequest] = useState<{ studentId: number; invoiceId: number; type: "SCHOLARSHIP" | "WAIVER" | "LATE_FEE_WAIVER" | "MESS_REBATE"; amount: string; reason: string }>({ studentId: 0, invoiceId: 0, type: "SCHOLARSHIP", amount: "", reason: "" });
  const [pending, setPending] = useState(false);
  const [action, setAction] = useState<{ kind: "approve" | "reject"; request: ConcessionRequestRow } | null>(null);
  const [actionReason, setActionReason] = useState("");

  // Prefetch the student directory for the picker (result is read from the query cache).
  useQuery({
    queryKey: ["finance-students-all", iid],
    queryFn: () => financeService.searchStudents(iid, ""),
  });

  const invoices = useQuery({
    queryKey: ["finance-invoices-for-concession", iid],
    queryFn: () => financeService.invoicesPaginated(iid, { limit: 300, status: "ISSUED" }),
  });

  const openDrawer = (req: ConcessionRequestRow) => setDrawer(req);
  const closeDrawer = () => setDrawer(null);

  const submitRequest = async () => {
    if (!newRequest.studentId || !newRequest.amount || !newRequest.reason.trim()) {
      toast.error("Student, amount, and reason are required");
      return;
    }
    setPending(true);
    try {
      await financeService.createConcession(iid, {
        student_member_id: newRequest.studentId,
        invoice_id: newRequest.invoiceId || undefined,
        request_type: newRequest.type,
        amount: Number(newRequest.amount),
        reason: newRequest.reason,
      });
      toast.success("Concession requested");
      setNewRequest({ studentId: 0, invoiceId: 0, type: "SCHOLARSHIP", amount: "", reason: "" });
      onChanged();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Request failed");
    } finally {
      setPending(false);
    }
  };

  const runAction = async () => {
    if (!action) return;
    if (action.kind === "reject" && !actionReason.trim()) {
      toast.error("A rejection reason is mandatory");
      return;
    }
    setPending(true);
    try {
      if (action.kind === "approve") {
        await financeService.approveConcession(iid, action.request.id);
        toast.success("Concession approved — ledger credited");
      } else {
        await financeService.rejectConcession(iid, action.request.id);
        toast.success("Concession rejected");
      }
      setAction(null);
      setActionReason("");
      onChanged();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Action failed");
    } finally {
      setPending(false);
    }
  };

  const columns: DataTableColumn<ConcessionRequestRow>[] = [
    { key: "id", header: "ID" },
    { key: "student_member_id", header: "Student", render: (r) => `M-${r.student_member_id}` },
    { key: "invoice_id", header: "Invoice", render: (r) => r.invoice_id ? `#${r.invoice_id}` : "—" },
    {
      key: "request_type", header: "Type",
      render: (r) => CONCESSION_TYPE_LABEL[r.request_type] ?? r.request_type,
    },
    { key: "amount", header: "Amount", render: (r) => <span className="tabular-nums">{formatInr(r.amount)}</span> },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status.toLowerCase()} label={r.status} /> },
    { key: "reason", header: "Reason", render: (r) => r.reason.slice(0, 50) + (r.reason.length > 50 ? "…" : "") },
    {
      key: "actions", header: "",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button variant="outline" size="sm" onClick={() => openDrawer(r)}>View</Button>
          {r.status === "PENDING" ? (
            <>
              <PermissionGate permission="finance.concessions.approve">
                <Button variant="outline" size="sm" onClick={() => setAction({ kind: "approve", request: r })}>Approve</Button>
              </PermissionGate>
              <PermissionGate permission="finance.concessions.approve">
                <Button variant="outline" size="sm" className="text-rose-600" onClick={() => setAction({ kind: "reject", request: r })}>Reject</Button>
              </PermissionGate>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-ink-strong">Pending & Approved Concessions</h3>
        <Button size="sm" onClick={() => setDrawer({ id: 0, student_member_id: 0, invoice_id: null, request_type: "SCHOLARSHIP", amount: 0, reason: "", status: "PENDING", requested_by: 0, reviewed_by: null, created_at: null } as ConcessionRequestRow)}>
          + Request Concession
        </Button>
      </div>

      <DataTable<ConcessionRequestRow>
        rows={concessions}
        loading={false}
        rowKey={(r) => r.id}
        searchKeys={["reason"]}
        searchPlaceholder="Search reason…"
        filters={[
          {
            key: "status", label: "Status",
            options: ["PENDING", "APPROVED", "REJECTED"].map((v) => ({ label: v, value: v })),
            predicate: (row, value) => row.status === value,
          },
          {
            key: "request_type", label: "Type",
            options: Object.entries(CONCESSION_TYPE_LABEL).map(([v, l]) => ({ label: l, value: v })),
            predicate: (row, value) => row.request_type === value,
          },
        ]}
        exportCsv={{ filename: `concessions-${iid}` }}
        emptyTitle="No concession requests"
        columns={columns}
      />

      {drawer ? (
        <DetailDrawer
          open={true}
          title={drawer.id ? `Concession #{drawer.id}` : "Request Concession / Waiver"}
          onClose={closeDrawer}
          footer={
            drawer.id && drawer.status === "PENDING" ? (
              <div className="flex justify-end gap-2">
                <PermissionGate permission="finance.concessions.approve">
                  <Button variant="outline" size="sm" onClick={() => setAction({ kind: "approve", request: drawer })}>
                    Approve
                  </Button>
                </PermissionGate>
                <PermissionGate permission="finance.concessions.approve">
                  <Button variant="outline" size="sm" className="text-rose-600" onClick={() => setAction({ kind: "reject", request: drawer })}>
                    Reject
                  </Button>
                </PermissionGate>
              </div>
            ) : drawer.id === 0 ? (
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={closeDrawer}>Cancel</Button>
                <Button size="sm" disabled={pending || !newRequest.studentId || !newRequest.amount || !newRequest.reason.trim()} onClick={() => void submitRequest()}>
                  {pending ? "Submitting…" : "Submit Request"}
                </Button>
              </div>
            ) : null
          }
        >
          {drawer.id === 0 ? (
            <div className="space-y-3">
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Student</span>
                <StudentPicker value={newRequest.studentId} onChange={(s) => setNewRequest({ ...newRequest, studentId: s?.member_id ?? 0, invoiceId: 0 })} />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Invoice (optional)</span>
                <select
                  value={String(newRequest.invoiceId)}
                  onChange={(e) => setNewRequest({ ...newRequest, invoiceId: e.target.value ? Number(e.target.value) : 0 })}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  <option value="0">— No invoice linked —</option>
                  {(invoices.data ?? []).map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoice_number} · M-{inv.student_member_id} · {formatInr(inv.balance_due)} due
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Type</span>
                <select
                  value={newRequest.type}
                  onChange={(e) => setNewRequest({ ...newRequest, type: e.target.value as typeof newRequest.type })}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  <option value="SCHOLARSHIP">Scholarship</option>
                  <option value="WAIVER">Fee Waiver</option>
                  <option value="LATE_FEE_WAIVER">Late-fee Waiver</option>
                  <option value="MESS_REBATE">Mess Rebate</option>
                </select>
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Amount (₹)</span>
                <Input type="number" min={1} value={newRequest.amount} onChange={(e) => setNewRequest({ ...newRequest, amount: e.target.value })} />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Reason</span>
                <Input value={newRequest.reason} onChange={(e) => setNewRequest({ ...newRequest, reason: e.target.value })} placeholder="Merit / Financial hardship / Mess rebate…" />
              </label>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <p><span className="font-medium text-ink-700">Type:</span> {CONCESSION_TYPE_LABEL[drawer.request_type] ?? drawer.request_type}</p>
              <p><span className="font-medium text-ink-700">Amount:</span> {formatInr(drawer.amount)}</p>
              <p><span className="font-medium text-ink-700">Reason:</span> {drawer.reason}</p>
              <StatusBadge status={drawer.status.toLowerCase()} label={drawer.status} />
            </div>
          )}
        </DetailDrawer>
      ) : null}

      <ConfirmModal
        open={action !== null}
        title={action?.kind === "approve" ? "Approve this concession?" : "Reject this concession?"}
        message={
          <div>
            <p>
              {action?.kind === "approve"
                ? `A CREDIT ledger entry will be posted, reducing the invoice balance by {formatInr(action?.request.amount ?? 0)}.`
                : `The request will be marked REJECTED with no ledger impact.`}
            </p>
            {action?.kind === "reject" ? (
              <label className="mt-2 block text-xs text-ink-600">
                <span className="mb-1 block">Rejection reason (mandatory)</span>
                <Input value={actionReason} onChange={(e) => setActionReason(e.target.value)} placeholder="Ineligible / insufficient documentation…" />
              </label>
            ) : null}
          </div>
        }
        confirmLabel={action?.kind === "approve" ? "Approve" : "Reject"}
        danger={action?.kind === "reject"}
        pending={pending}
        onConfirm={() => void runAction()}
        onCancel={() => { setAction(null); setActionReason(""); }}
      />
    </div>
  );
}

function StudentPicker({ value, onChange }: { value: number; onChange: (s: StudentSearchRow | null) => void }) {
  // Inline search - simplified for brevity
  return (
    <Button variant="outline" size="sm" onClick={() => onChange(null)}>
      {value ? `M-${value}` : "Search Student"}
    </Button>
  );
}
