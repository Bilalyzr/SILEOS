import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { api } from "@/api/axios";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ProofField } from "./ProofField";
import { ProofLink } from "./ProofLink";
import { fmtDate, QueryBoundary, studentRoot } from "./student-ui";

interface LeaveRequest {
  id: number;
  leave_type: string;
  from_date: string;
  to_date: string;
  reason: string | null;
  status: string;
  reviewed_at: string | null;
  review_remark: string | null;
  attachment_url?: string | null;
  proof_file?: string | null;
}

const EMPTY = { leave_type: "MEDICAL", from_date: "", to_date: "", reason: "", attachment_url: "" };

const columns = (institutionId: number): DataTableColumn<LeaveRequest>[] => [
  { key: "leave_type", header: "Type", render: (r) => <StatusBadge status={r.leave_type} label={r.leave_type.replace(/_/g, " ").toLowerCase()} /> },
  { key: "from_date", header: "From", render: (r) => fmtDate(r.from_date) },
  { key: "to_date", header: "To", render: (r) => fmtDate(r.to_date) },
  { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
  { key: "proof_file", header: "Proof", render: (r) => <ProofLink institutionId={institutionId} proofFile={r.proof_file} link={r.attachment_url} /> },
  { key: "reviewed_at", header: "Reviewed", render: (r) => fmtDate(r.reviewed_at) },
  { key: "review_remark", header: "Remark", render: (r) => r.review_remark || "—" },
];

export function LeaveSection({ institutionId }: { institutionId: number }) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["student-leaves", institutionId],
    queryFn: () => api.get<LeaveRequest[]>(`${studentRoot(institutionId)}/leave`).then((r) => r.data),
  });
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState(EMPTY);
  const submit = useMutation({
    mutationFn: () =>
      api.post(`${studentRoot(institutionId)}/leave`, { ...form, attachment_url: form.attachment_url || null }),
    onSuccess: () => {
      setOpen(false);
      setForm(EMPTY);
      void client.invalidateQueries({ queryKey: ["student-leaves", institutionId] });
    },
  });

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">My leave / OD requests</h3>
        <Button onClick={() => setOpen(true)}><FileText size={16} className="mr-2" /> Apply leave / OD</Button>
      </div>
      <QueryBoundary query={query} label="your leave requests">
        <DataTable<LeaveRequest>
          rows={Array.isArray(query.data) ? query.data : []}
          rowKey={(r) => r.id}
          emptyTitle="No leave requests"
          columns={columns(institutionId)}
        />
      </QueryBoundary>
      <DetailDrawer open={open} title="Apply leave / on-duty" onClose={() => setOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-ink-700">Type</label>
            <Select value={form.leave_type} onValueChange={(v) => setForm({ ...form, leave_type: v })}>
              <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="MEDICAL">Medical</SelectItem>
                <SelectItem value="PERSONAL">Personal</SelectItem>
                <SelectItem value="ON_DUTY_EVENT">On-duty event</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink-700">From date</label>
              <Input type="date" value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value })} required />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink-700">To date</label>
              <Input type="date" value={form.to_date} min={form.from_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} required />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink-700">Reason</label>
            <Textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} rows={3} required />
          </div>
          <ProofField institutionId={institutionId} value={form.attachment_url} onChange={(attachment_url) => setForm({ ...form, attachment_url })} />
          {submit.isError && <p role="alert" className="text-sm text-rose-600">{errorMessage(submit.error, "Could not submit the request.")}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={submit.isPending}>{submit.isPending ? "Submitting..." : "Submit"}</Button>
          </div>
        </form>
      </DetailDrawer>
    </section>
  );
}
