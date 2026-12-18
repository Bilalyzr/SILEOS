/**
 * Student Requests — /student/requests
 * Clean 2-tab workspace: Campus Notices & Certificates/Service Desk
 */
import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { usePermission } from "@/auth/rbac/usePermission";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, FileText, AlertCircle, CheckCircle, Clock, CalendarDays, BookOpen, DoorOpen, User, Download, File, Bell, ShieldCheck, ShieldAlert, Mail, FileCheck, Trash2, Eye, Paperclip } from "lucide-react";
import { api } from "@/api/axios";
import { format, parseISO, isPast } from "date-fns";

const ROOT = (iid: number) => `/institutions/${iid}/student`;

interface CampusNotice {
  id: number;
  title: string;
  body: string;
  category: string;
  priority: string;
  target_scope: string;
  published_at: string;
  is_read: boolean;
  attachment_url?: string;
}

interface ServiceRequest {
  id: number;
  request_type: "BONAFIDE" | "STUDY_CERT" | "CONDUCT_CERT" | "TC_REQUEST" | "ID_REISSUE" | "GRIEVANCE";
  purpose: string;
  details?: string;
  status: "SUBMITTED" | "IN_REVIEW" | "READY" | "REJECTED";
  document_url?: string;
  reviewed_by?: number;
  review_remark?: string;
  reviewed_at?: string;
  created_at: string;
  updated_at: string;
}

function StatusBadgeWrapper({ status }: { status: string }) {
  const colors: Record<string, "emerald" | "amber" | "rose" | "slate" | "blue" | "purple"> = {
    SUBMITTED: "blue",
    IN_REVIEW: "amber",
    READY: "emerald",
    REJECTED: "rose",
    BONAFIDE: "blue",
    STUDY_CERT: "purple",
    CONDUCT_CERT: "emerald",
    TC_REQUEST: "amber",
    ID_REISSUE: "rose",
    GRIEVANCE: "rose",
    ACADEMIC: "blue",
    EXAM: "purple",
    FINANCE: "amber",
    HOSTEL: "emerald",
    TRANSPORT: "blue",
    GENERAL: "slate",
    NORMAL: "slate",
    IMPORTANT: "amber",
    URGENT: "rose",
  };
  return <StatusBadge status={status} customColor={colors[status] || "slate"} />;
}

function NoticeTypeIcon({ category }: { category: string }) {
  switch (category) {
    case "ACADEMIC": return <BookOpen size={16} className="text-blue-600" />;
    case "EXAM": return <FileText size={16} className="text-purple-600" />;
    case "FINANCE": return <FileText size={16} className="text-amber-600" />;
    case "HOSTEL": return <FileText size={16} className="text-emerald-600" />;
    case "TRANSPORT": return <FileText size={16} className="text-blue-600" />;
    default: return <Bell size={16} className="text-ink-500" />;
  }
}

function RequestTypeIcon({ type }: { type: string }) {
  switch (type) {
    case "BONAFIDE": return <FileCheck size={16} className="text-blue-600" />;
    case "STUDY_CERT": return <FileText size={16} className="text-purple-600" />;
    case "CONDUCT_CERT": return <FileCheck size={16} className="text-emerald-600" />;
    case "TC_REQUEST": return <FileText size={16} className="text-amber-600" />;
    case "ID_REISSUE": return <FileText size={16} className="text-rose-600" />;
    case "GRIEVANCE": return <FileText size={16} className="text-rose-600" />;
    default: return <FileText size={16} className="text-ink-500" />;
  }
}

function NoticesTab({ institutionId }: { institutionId: number }) {
  const queryClient = useQueryClient();
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [isReadFilter, setIsReadFilter] = React.useState<string>("all");
  const [openDrawer, setOpenDrawer] = React.useState<CampusNotice | null>(null);

  const { data: notices } = useQuery({
    queryKey: ["student-notices", institutionId, categoryFilter, isReadFilter],
    queryFn: () => api.get<CampusNotice[]>(`${ROOT(institutionId)}/notices`, {
      params: {
        category: categoryFilter === "all" ? undefined : categoryFilter,
        is_read: isReadFilter === "all" ? undefined : isReadFilter === "read",
        limit: 100,
      },
    }).then((r) => r.data),
    enabled: !!institutionId,
  });

  const markReadMutation = useMutation({
    mutationFn: (noticeId: number) => api.post(`${ROOT(institutionId)}/notices/${noticeId}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["student-notices", institutionId] }),
  });

  const filteredNotices = notices?.filter((n) => {
    if (categoryFilter !== "all" && n.category !== categoryFilter) return false;
    if (isReadFilter === "read" && !n.is_read) return false;
    if (isReadFilter === "unread" && n.is_read) return false;
    return true;
  }) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <Select value={categoryFilter} onValueChange={(v: string) => setCategoryFilter(v)} className="w-48">
          <SelectTrigger><SelectValue placeholder="All categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            <SelectItem value="ACADEMIC">Academic</SelectItem>
            <SelectItem value="EXAM">Exam</SelectItem>
            <SelectItem value="FINANCE">Finance</SelectItem>
            <SelectItem value="HOSTEL">Hostel</SelectItem>
            <SelectItem value="TRANSPORT">Transport</SelectItem>
            <SelectItem value="GENERAL">General</SelectItem>
          </SelectContent>
        </Select>
        <Select value={isReadFilter} onValueChange={(v: string) => setIsReadFilter(v)} className="w-36">
          <SelectTrigger><SelectValue placeholder="All" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="unread">Unread</SelectItem>
            <SelectItem value="read">Read</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable<CampusNotice>
        rows={filteredNotices}
        rowKey={(r) => r.id}
        loading={!notices}
        emptyTitle="No notices"
        emptyDescription={categoryFilter !== "all" ? `No ${categoryFilter} notices` : "No campus notices"}
        onRowClick={(n) => setOpenDrawer(n)}
        columns={[
          {
            key: "published_at", header: "Date", className: "w-36 tabular-nums",
            render: (n) => format(parseISO(n.published_at), "PP"),
          },
          {
            key: "priority", header: "Priority", className: "w-28",
            render: (n) => <StatusBadgeWrapper status={n.priority} />,
          },
          {
            key: "category", header: "Category", className: "w-28",
            render: (n) => (
              <div className="flex items-center gap-1">
                <NoticeTypeIcon category={n.category} />
                <span>{n.category}</span>
              </div>
            ),
          },
          {
            key: "title", header: "Title", className: "min-w-[250px]",
            render: (n) => (
              <div className="flex items-center gap-2">
                {!n.is_read && <div className="w-2 h-2 rounded-full bg-blue-600" />}
                <span className={`font-medium ${!n.is_read ? "text-ink-900" : "text-ink-600"}`}>{n.title}</span>
              </div>
            ),
          },
          {
            key: "is_read", header: "Status", className: "w-28",
            render: (n) => n.is_read
              ? <span className="inline-flex items-center gap-1 text-emerald-600 font-medium"><CheckCircle size={14} /> Read</span>
              : <span className="inline-flex items-center gap-1 text-amber-600 font-medium"><Bell size={14} /> Unread</span>,
          },
          {
            key: "actions", header: "", className: "w-32",
            render: (n) => (
              <div className="flex items-center justify-center gap-1">
                <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); markReadMutation.mutate(n.id); }} className="p-1" aria-label="Mark as read">
                  {n.is_read ? <Eye size={14} className="text-emerald-600" /> : <Mail size={14} className="text-blue-600" />}
                </Button>
                {n.attachment_url && (
                  <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); window.open(n.attachment_url, "_blank"); }} className="p-1" aria-label="View attachment">
                    <Paperclip size={14} className="text-ink-500" />
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setOpenDrawer(n); }} className="p-1" aria-label="View details">
                  <Eye size={14} />
                </Button>
              </div>
            ),
          },
        ] as DataTableColumn<CampusNotice>[]}
      />

      <DetailDrawer open={!!openDrawer} title={openDrawer?.title || "Notice Details"} onClose={() => setOpenDrawer(null)}>
        {openDrawer && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 mb-4">
              <NoticeTypeIcon category={openDrawer.category} />
              <div>
                <p className="text-xs text-ink-500">Category</p>
                <p className="font-medium text-ink-900">{openDrawer.category}</p>
              </div>
              <div>
                <p className="text-xs text-ink-500">Priority</p>
                <StatusBadgeWrapper status={openDrawer.priority} />
              </div>
              <div>
                <p className="text-xs text-ink-500">Target</p>
                <p className="font-medium text-ink-900">{openDrawer.target_scope}</p>
              </div>
              <div>
                <p className="text-xs text-ink-500">Published</p>
                <p className="font-medium text-ink-900">{format(parseISO(openDrawer.published_at), "PPp")}</p>
              </div>
            </div>
            <div className="prose prose-sm max-w-none text-ink-700">
              {openDrawer.body}
            </div>
            {openDrawer.attachment_url && (
              <div className="pt-4 border-t border-ink-900/10">
                <a href={openDrawer.attachment_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-ink-900/15 bg-limestone-50 text-sm text-ink-700 hover:bg-ink-900/5 transition-colors">
                  <Paperclip size={16} /> Download Attachment
                </a>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

function RequestsTab({ institutionId }: { institutionId: number }) {
  const queryClient = useQueryClient();
  const [openModal, setOpenModal] = React.useState(false);
  const [form, setForm] = React.useState({ request_type: "BONAFIDE", purpose: "", details: "" });

  const { data: requests } = useQuery({
    queryKey: ["student-service-requests", institutionId],
    queryFn: () => api.get<ServiceRequest[]>(`${ROOT(institutionId)}/service-requests`).then((r) => r.data),
    enabled: !!institutionId,
  });

  const createMutation = useMutation({
    mutationFn: (data: typeof form) => api.post(`${ROOT(institutionId)}/service-requests`, data),
    onSuccess: () => {
      setOpenModal(false);
      setForm({ request_type: "BONAFIDE", purpose: "", details: "" });
      queryClient.invalidateQueries({ queryKey: ["student-service-requests", institutionId] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(form);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">My Service Requests</h3>
        <Button onClick={() => setOpenModal(true)}>
          <FileText size={16} className="mr-2" /> New Request
        </Button>
      </div>

      <DataTable<ServiceRequest>
        rows={requests ?? []}
        rowKey={(r) => r.id}
        loading={!requests}
        emptyTitle="No service requests"
        emptyDescription="Your certificate and service requests will appear here."
        columns={[
          {
            key: "request_type", header: "Type", className: "w-40",
            render: (r) => (
              <div className="flex items-center gap-1">
                <RequestTypeIcon type={r.request_type} />
                <span>{r.request_type.replace("_", " ")}</span>
              </div>
            ),
          },
          {
            key: "purpose", header: "Purpose", className: "min-w-[200px]",
          },
          {
            key: "status", header: "Status", className: "w-32",
            render: (r) => <StatusBadgeWrapper status={r.status} />,
          },
          {
            key: "created_at", header: "Submitted", className: "w-36 tabular-nums",
            render: (r) => format(parseISO(r.created_at), "PP"),
          },
          {
            key: "reviewed_at", header: "Reviewed", className: "w-36 tabular-nums",
            render: (r) => r.reviewed_at ? format(parseISO(r.reviewed_at), "PP") : "—",
          },
          {
            key: "actions", header: "", className: "w-36",
            render: (r) => (
              <div className="flex items-center justify-center gap-1">
                {r.document_url && r.status === "READY" && (
                  <Button variant="ghost" size="sm" onClick={() => window.open(r.document_url, "_blank")} className="p-1" aria-label="Download certificate">
                    <Download size={14} className="text-emerald-600" />
                  </Button>
                )}
                {r.review_remark && (
                  <Button variant="ghost" size="sm" onClick={() => alert(r.review_remark)} className="p-1" aria-label="View remark">
                    <FileText size={14} className="text-ink-500" />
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
            <Select value={form.request_type} onValueChange={(v: string) => setForm({ ...form, request_type: v })} className="w-full">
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
            <Input value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} required placeholder="e.g., Higher studies, Visa, Bank loan, etc." />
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
            <Button type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? "Submitting..." : "Submit Request"}</Button>
          </div>
        </form>
      </DetailDrawer>
    </div>
  );
}

export function StudentRequests() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  const institutionId = ws?.institutionId;

  if (loading || !institutionId) return <WorkspaceFrame role={role} ws={ws} loading={loading} title="Notices & Requests" subtitle="Loading..." />;

  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      title="Notices & Requests"
      subtitle="Campus announcements and official service requests."
    >
      <Tabs defaultValue="notices" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="notices"><Bell size={16} className="mr-2" /> Campus Notices</TabsTrigger>
          <TabsTrigger value="requests"><FileText size={16} className="mr-2" /> Certificates & Service Desk</TabsTrigger>
        </TabsList>
        <TabsContent value="notices" className="mt-4">
          <NoticesTab institutionId={institutionId} />
        </TabsContent>
        <TabsContent value="requests" className="mt-4">
          <RequestsTab institutionId={institutionId} />
        </TabsContent>
      </Tabs>
    </WorkspaceFrame>
  );
}