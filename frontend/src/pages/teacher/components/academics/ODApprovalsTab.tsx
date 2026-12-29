/** Tab 4 — Student Leave & OD Approvals */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { ProofLink } from "@/pages/student/components/academics/ProofLink";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsLoading, CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import type { StudentLeaveRequest } from "./academics-types";
import type { UseMutationResult } from "@tanstack/react-query";
import { formatDateShort, leaveStatusTone } from "./academics-helpers";

interface ODApprovalsTabProps {
  iid: number;
  odRequests: { data?: StudentLeaveRequest[]; isLoading: boolean; isError: boolean; error: unknown; refetch: () => void };
  odDrawer: StudentLeaveRequest | null;
  setOdDrawer: (r: StudentLeaveRequest | null) => void;
  approveOD: UseMutationResult<unknown, Error, { id: number; action: "approve" | "reject"; remark?: string }>;
  odRemark: string;
  setOdRemark: (v: string) => void;
}

export function ODApprovalsTab({
  iid,
  odRequests,
  odDrawer,
  setOdDrawer,
  approveOD,
  odRemark,
  setOdRemark,
}: ODApprovalsTabProps) {
  const [filterStatus, setFilterStatus] = useState<string>("PENDING");

  if (odRequests.isLoading) return <CampusOsLoading label="Loading requests…" />;
  if (odRequests.isError) return <CampusOsError message={String(odRequests.error)} retry={() => odRequests.refetch()} />;

  const requests = odRequests.data ?? [];
  const pendingCount = requests.filter((r) => r.status === "PENDING").length;
  const filteredRequests = filterStatus === "all" ? requests : requests.filter((r) => r.status === filterStatus);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-ink-900">Leave & OD Approvals</h3>
          <p className="text-sm text-ink-500">{pendingCount} pending · {requests.length} total</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Filter" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="APPROVED">Approved</SelectItem>
              <SelectItem value="REJECTED">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Requests Table */}
      <DataTable<StudentLeaveRequest>
        rows={filteredRequests}
        loading={odRequests.isLoading}
        rowKey={(r) => r.id}
        searchKeys={["student_name", "student_admission_no", "batch_name", "reason"]}
        searchPlaceholder="Search student, admission no, batch, reason…"
        columns={[
          { key: "student_name", header: "Student", render: (r) => (
            <div>
              <p className="font-medium text-ink-900">{r.student_name}</p>
              <p className="text-xs text-ink-500">Adm: {r.student_admission_no}</p>
            </div>
          )},
          { key: "batch_name", header: "Batch" },
          { key: "leave_type", header: "Type", render: (r) => <StatusBadge status={r.leave_type.toLowerCase()} label={r.leave_type} /> },
          { key: "from_date", header: "From", render: (r) => formatDateShort(r.from_date) },
          { key: "to_date", header: "To", render: (r) => formatDateShort(r.to_date) },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={leaveStatusTone(r.status)} label={r.status} /> },
          { key: "attendance_pct", header: "Attendance %", render: (r) => <span className={`tabular-nums font-semibold ${r.attendance_pct < 75 ? "text-rose-600" : "text-emerald-600"}`}>{r.attendance_pct}%</span> },
          { key: "actions", header: "", render: (r) => (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="sm" onClick={() => setOdDrawer(r)}>View</Button>
            </div>
          )},
        ]}
        exportCsv={{ filename: `od-requests-${iid}` }}
        emptyTitle="No leave/OD requests"
        emptyDescription="Student requests will appear here."
      />

      {/* Detail Drawer */}
      <DetailDrawer
        open={odDrawer !== null}
        title={odDrawer ? `Leave Request — ${odDrawer.student_name} (Adm: ${odDrawer.student_admission_no})` : "Leave Request"}
        onClose={() => { setOdDrawer(null); setOdRemark(""); }}
        footer={
          odDrawer && odDrawer.status === "PENDING" ? (
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setOdDrawer(null); setOdRemark(""); }}>Close</Button>
              <Button variant="outline" className="text-rose-600" onClick={() => {
                approveOD.mutate({ id: odDrawer!.id, action: "reject", remark: odRemark.trim() || undefined });
                setOdRemark("");
              }} disabled={approveOD.isPending}>Reject</Button>
              <Button onClick={() => {
                approveOD.mutate({ id: odDrawer!.id, action: "approve", remark: odRemark.trim() || undefined });
                setOdRemark("");
              }} disabled={approveOD.isPending}>Approve</Button>
            </div>
          ) : null
        }
      >
        {odDrawer && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <InfoRow label="Student" value={odDrawer.student_name} />
              <InfoRow label="Admission No" value={odDrawer.student_admission_no} />
              <InfoRow label="Batch" value={odDrawer.batch_name} />
              <InfoRow label="Type" value={odDrawer.leave_type} />
              <InfoRow label="Dates" value={`${formatDateShort(odDrawer.from_date)} to ${formatDateShort(odDrawer.to_date)}`} />
              <InfoRow label="Attendance %" value={`${odDrawer.attendance_pct}%`} tone={odDrawer.attendance_pct < 75 ? "danger" : "success"} />
            </div>

            <div className="rounded-lg bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
              <h4 className="text-sm font-semibold text-ink-900 mb-2">Reason</h4>
              <p className="text-sm text-ink-700 whitespace-pre-wrap">{odDrawer.reason || "—"}</p>
            </div>

            {odDrawer.attachment_url && (
              <div className="rounded-lg bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
                <h4 className="text-sm font-semibold text-ink-900 mb-2">Attachment</h4>
                <p className="flex items-center gap-1 text-sm">
                  <Download size={14} />
                  <ProofLink institutionId={iid} proofFile={odDrawer.attachment_url.startsWith("proof:") ? odDrawer.attachment_url.slice(6) : null}
                    link={odDrawer.attachment_url.startsWith("https://") ? odDrawer.attachment_url : null} />
                </p>
              </div>
            )}

            {odDrawer.status !== "PENDING" && (
              <div className="rounded-lg bg-amber-50 p-4" style={{ border: "1px solid #e4e7ec" }}>
                <h4 className="text-sm font-semibold text-amber-800 mb-2">Decision</h4>
                <p className="text-sm text-amber-700">
                  <strong>{odDrawer.status === "APPROVED" ? "Approved" : "Rejected"}</strong>
                  {odDrawer.reviewed_at && ` on ${formatDateShort(odDrawer.reviewed_at)}`}
                  {odDrawer.review_remark && ` — ${odDrawer.review_remark}`}
                </p>
              </div>
            )}

            {odDrawer.status === "PENDING" && (
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Remark (required for rejection)</span>
                <textarea
                  rows={2}
                  className="w-full rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={odRemark}
                  onChange={(e) => setOdRemark(e.target.value)}
                  placeholder="Enter remark for rejection…"
                />
              </label>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

function InfoRow({ label, value, tone }: { label: string; value: string; tone?: "success" | "danger" }) {
  return (
    <div>
      <p className="text-xs text-ink-500">{label}</p>
      <p className={`text-sm font-medium ${tone === "danger" ? "text-rose-600" : tone === "success" ? "text-emerald-600" : "text-ink-900"}`}>{value}</p>
    </div>
  );
}