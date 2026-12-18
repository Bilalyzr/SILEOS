/** Certificate and service desk: POST/GET /student/service-requests with live status and a download link when a document is ready. */
import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CampusOsError, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, FileCheck, FileText } from "lucide-react";
import { api } from "@/api/axios";
import { fmtDate as fmt } from "../academics/student-ui";

const ROOT = (iid: number) => `/institutions/${iid}/student`;

interface ServiceRequest {
  id: number;
  request_type: string;
  purpose: string;
  details?: string;
  status: string;
  document_url?: string | null;
  review_remark?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

const StatusBadgeWrapper = ({ status }: { status: string }) => <StatusBadge status={status} label={status.replace(/_/g, " ").toLowerCase()} />;

function RequestTypeIcon({ type }: { type: string }) {
  return type.endsWith("CERT") || type === "BONAFIDE" ? <FileCheck size={16} className="text-emerald-600" /> : <FileText size={16} className="text-ink-500" />;
}

export function ServiceRequestsTab({ institutionId }: { institutionId: number }) {
  const queryClient = useQueryClient();
  const [openModal, setOpenModal] = React.useState(false);
  const [form, setForm] = React.useState({ request_type: "BONAFIDE", purpose: "", details: "" });

  const requestsQ = useQuery({
    queryKey: ["student-service-requests", institutionId],
    queryFn: () => api.get<ServiceRequest[]>(`${ROOT(institutionId)}/service-requests`).then((r) => r.data),
    enabled: !!institutionId,
  });

  const requests = requestsQ.data;
  const createMutation = useMutation({
    mutationFn: (data: { request_type: string; purpose: string; details?: string }) => api.post(`${ROOT(institutionId)}/service-requests`, data),
    onSuccess: () => {
      setOpenModal(false);
      setForm({ request_type: "BONAFIDE", purpose: "", details: "" });
      queryClient.invalidateQueries({ queryKey: ["student-service-requests", institutionId] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({ ...form, purpose: form.purpose.trim().slice(0, 200), details: form.details.trim() || undefined });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">My Service Requests</h3>
        <Button onClick={() => setOpenModal(true)}>
          <FileText size={16} className="mr-2" /> New Request
        </Button>
      </div>

      {requestsQ.isError ? <CampusOsError message={errorMessage(requestsQ.error, "Your requests could not be loaded.")} retry={() => void requestsQ.refetch()} /> : null}
      {createMutation.isError ? <CampusOsError message={errorMessage(createMutation.error, "The request could not be submitted.")} retry={() => createMutation.reset()} /> : null}
      <DataTable<ServiceRequest>
        rows={requests ?? []}
        rowKey={(r) => r.id}
        loading={requestsQ.isLoading}
        emptyTitle="No service requests"
        emptyDescription="Your certificate and service requests will appear here."
        columns={[
          {
            key: "request_type", header: "Type", className: "w-40",
            render: (r) => (
              <div className="flex items-center gap-1">
                <RequestTypeIcon type={r.request_type} />
                <span>{r.request_type.replace(/_/g, " ")}</span>
              </div>
            ),
          },
          {
            key: "purpose", header: "Purpose", className: "min-w-[200px]",
            render: (r) => (<span>{r.purpose}{r.review_remark ? <span className="block text-xs text-ink-500">Remark: {r.review_remark}</span> : null}</span>),
          },
          {
            key: "status", header: "Status", className: "w-32",
            render: (r) => <StatusBadgeWrapper status={r.status} />,
          },
          {
            key: "created_at", header: "Submitted", className: "w-36 tabular-nums",
            render: (r) => fmt(r.created_at),
          },
          {
            key: "reviewed_at", header: "Reviewed", className: "w-36 tabular-nums",
            render: (r) => fmt(r.reviewed_at),
          },
          {
            key: "actions", header: "", className: "w-36",
            render: (r) => (
              <div className="flex items-center justify-center gap-1">
                {r.document_url && (
                  <Button variant="ghost" size="sm" onClick={() => window.open(r.document_url ?? "", "_blank", "noopener")} className="p-1" aria-label={`Download document for request ${r.id}`}>
                    <Download size={14} className="text-emerald-600" />
                  </Button>
                )}
              </div>
            ),
          },
        ] as DataTableColumn<ServiceRequest>[]}
      />

      <DetailDrawer open={openModal} title="New Service Request" onClose={() => setOpenModal(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Request Type</label>
            <Select value={form.request_type} onValueChange={(v: string) => setForm({ ...form, request_type: v })}>
              <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="BONAFIDE">Bonafide Certificate</SelectItem>
                <SelectItem value="STUDY_CERT">Study Certificate</SelectItem>
                <SelectItem value="CONDUCT_CERT">Conduct Certificate</SelectItem>
                <SelectItem value="TC_REQUEST">Transfer Certificate</SelectItem>
                <SelectItem value="ID_REISSUE">ID Card Reissue</SelectItem>
                <SelectItem value="GRIEVANCE">General Grievance</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Purpose</label>
            <Input maxLength={200} value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} required placeholder="e.g., Higher studies, Visa, Bank loan, etc." />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Details (optional)</label>
            <Textarea value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} rows={4} placeholder="Any additional details or supporting information..." />
          </div>
          <p className="text-xs text-ink-500">
            Note: Processing time varies by request type. Bonafide/Study/Conduct certificates typically take 2-3 working days.
            Transfer Certificate and ID Reissue may take longer. Grievances are reviewed within 5 working days.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenModal(false)}>Cancel</Button>
            <Button type="submit" disabled={createMutation.isPending || !form.purpose.trim()}>{createMutation.isPending ? "Submitting..." : "Submit Request"}</Button>
          </div>
        </form>
      </DetailDrawer>
    </div>
  );
}

