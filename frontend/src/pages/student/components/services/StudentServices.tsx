/**
 * Student Services Hub — /student/services
 * Clean 3-tab self-service workspace: Hostel, Transport, Library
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
import { Calendar, FileText, AlertCircle, CheckCircle, Clock, CalendarDays, BookOpen, DoorOpen, User, Download, File, Video, Layers, Building, Bus, Book, Wrench, QrCode, MapPin, ShieldCheck, ShieldAlert, Key, Utensils, MessageSquare, Bell, Printer, Home } from "lucide-react";
import { api } from "@/api/axios";
import { format, parseISO, isPast, differenceInDays } from "date-fns";

const ROOT = (iid: number) => `/institutions/${iid}/student`;

interface HostelAllocation {
  id: number;
  block_name: string;
  room_no: string;
  floor: number;
  bed_no: string;
  roommate_names: string[];
  warden_name: string;
  curfew_time: string;
  status: "ACTIVE" | "CHECKED_OUT" | "PENDING";
}

interface HostelPass {
  id: number;
  pass_type: "DAY" | "NIGHT" | "WEEKEND";
  from_date: string;
  to_date: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CHECKED_OUT" | "CHECKED_IN" | "RETURNED" | "OVERDUE";
  qr_payload?: string;
  created_at: string;
  reviewed_at?: string;
}

interface MessMenu {
  day: string;
  breakfast: string;
  lunch: string;
  snacks: string;
  dinner: string;
}

interface MaintenanceComplaint {
  id: number;
  title: string;
  description: string;
  category: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  created_at: string;
  resolved_at?: string;
}

interface TransportAssignment {
  id: number;
  route_name: string;
  route_code: string;
  vehicle_no: string;
  driver_name: string;
  driver_phone: string;
  attendant_name: string;
  attendant_phone: string;
  stops: Array<{ stop_name: string; stop_time: string; order: number }>;
  status: "ACTIVE" | "ENDED";
  qr_payload?: string;
}

interface TransportAlert {
  id: number;
  route_id: number;
  route_name: string;
  type: "DELAY" | "BREAKDOWN" | "ROUTE_CHANGE" | "CANCELLED";
  message: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  created_at: string;
  valid_until?: string;
}

interface LibraryBorrow {
  id: number;
  book_title: string;
  isbn: string;
  author: string;
  issued_at: string;
  due_at: string;
  returned_at?: string;
  fine_amount: number;
  status: "ISSUED" | "OVERDUE" | "RETURNED";
}

interface LibraryBook {
  id: number;
  title: string;
  author: string;
  isbn: string;
  category: string;
  available_copies: number;
  total_copies: number;
}

function StatusBadgeWrapper({ status }: { status: string }) {
  const colors: Record<string, "emerald" | "amber" | "rose" | "slate" | "blue" | "purple"> = {
    ACTIVE: "emerald",
    PENDING: "amber",
    CHECKED_OUT: "blue",
    CHECKED_IN: "emerald",
    RETURNED: "slate",
    OVERDUE: "rose",
    APPROVED: "emerald",
    REJECTED: "rose",
    ISSUED: "blue",
    OPEN: "amber",
    IN_PROGRESS: "blue",
    RESOLVED: "emerald",
    CLOSED: "slate",
    INFO: "blue",
    WARNING: "amber",
    CRITICAL: "rose",
  };
  return <StatusBadge status={status} customColor={colors[status] || "slate"} />;
}

function HostelTab({ institutionId }: { institutionId: number }) {
  const { data: allocation } = useQuery({
    queryKey: ["student-hostel-me", institutionId],
    queryFn: () => api.get<HostelAllocation>(`${ROOT(institutionId)}/hostel/me`).then((r) => r.data).catch(() => null),
    enabled: !!institutionId,
  });
  const { data: passes } = useQuery({
    queryKey: ["student-hostel-passes", institutionId],
    queryFn: () => api.get<HostelPass[]>(`${ROOT(institutionId)}/hostel/passes`, { params: { student_user_id: undefined } }).then((r) => r.data),
    enabled: !!institutionId,
  });
  const { data: menu } = useQuery({
    queryKey: ["hostel-mess-menu", institutionId],
    queryFn: () => api.get<MessMenu[]>(`${ROOT(institutionId)}/hostel/mess-menu`).then((r) => r.data).catch(() => []),
    enabled: !!institutionId,
  });
  const { data: complaints } = useQuery({
    queryKey: ["student-maintenance-complaints", institutionId],
    queryFn: () => api.get<MaintenanceComplaint[]>(`${ROOT(institutionId)}/hostel/maintenance`).then((r) => r.data).catch(() => []),
    enabled: !!institutionId,
  });

  const [openGatePassModal, setOpenGatePassModal] = React.useState(false);
  const [openComplaintModal, setOpenComplaintModal] = React.useState(false);
  const [gatePassForm, setGatePassForm] = React.useState({ pass_type: "DAY", from_date: "", to_date: "", reason: "" });
  const [complaintForm, setComplaintForm] = React.useState({ title: "", description: "", category: "ELECTRICAL" });
  const queryClient = useQueryClient();

  const createPassMutation = useMutation({
    mutationFn: (data: typeof gatePassForm) => api.post(`${ROOT(institutionId)}/hostel/passes`, data),
    onSuccess: () => {
      setOpenGatePassModal(false);
      setGatePassForm({ pass_type: "DAY", from_date: "", to_date: "", reason: "" });
      queryClient.invalidateQueries({ queryKey: ["student-hostel-passes", institutionId] });
    },
  });

  const createComplaintMutation = useMutation({
    mutationFn: (data: typeof complaintForm) => api.post(`${ROOT(institutionId)}/hostel/maintenance`, data),
    onSuccess: () => {
      setOpenComplaintModal(false);
      setComplaintForm({ title: "", description: "", category: "ELECTRICAL" });
      queryClient.invalidateQueries({ queryKey: ["student-maintenance-complaints", institutionId] });
    },
  });

  if (!allocation) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-ink-900/10 bg-limestone-50 p-8 text-center">
          <Home size={48} className="mx-auto mb-4 text-ink-300" />
          <h3 className="text-lg font-semibold text-ink-900 mb-2">No Hostel Allocation</h3>
          <p className="text-ink-500 mb-4">You are not currently allocated a hostel room.</p>
          <Button variant="outline" onClick={() => { /* navigate to hostel application */ }}>
            <Home size={16} className="mr-2" /> Apply for Hostel
          </Button>
        </div>
        <div className="rounded-xl border border-ink-900/10 bg-white p-6">
          <h3 className="font-semibold text-ink-900 mb-4">Hostel Facilities</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4 text-center">
              <Utensils size={24} className="mx-auto mb-2 text-amber-600" />
              <p className="font-medium text-ink-900">Mess & Dining</p>
              <p className="text-sm text-ink-500">Hygienic meals, special diet options</p>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4 text-center">
              <Wrench size={24} className="mx-auto mb-2 text-blue-600" />
              <p className="font-medium text-ink-900">Maintenance</p>
              <p className="text-sm text-ink-500">24/7 support for room issues</p>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4 text-center">
              <ShieldCheck size={24} className="mx-auto mb-2 text-emerald-600" />
              <p className="font-medium text-ink-900">Security</p>
              <p className="text-sm text-ink-500">24/7 security, biometric access</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Allocation Card */}
      <div className="rounded-xl border border-ink-900/10 bg-white overflow-hidden">
        <div className="px-6 py-4 bg-limestone-50 border-b border-ink-900/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-100 p-2">
              <Home size={24} className="text-blue-600" />
            </div>
            <div>
              <h3 className="font-semibold text-ink-900">My Hostel Allocation</h3>
              <p className="text-sm text-ink-500">{allocation.block_name} • Room {allocation.room_no} • Bed {allocation.bed_no}</p>
            </div>
          </div>
          <StatusBadgeWrapper status={allocation.status} />
        </div>
        <div className="p-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4">
            <p className="text-xs text-ink-500">Block / Room</p>
            <p className="font-bold text-ink-900">{allocation.block_name} / {allocation.room_no}</p>
          </div>
          <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4">
            <p className="text-xs text-ink-500">Floor / Bed</p>
            <p className="font-bold text-ink-900">{allocation.floor} / {allocation.bed_no}</p>
          </div>
          <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4">
            <p className="text-xs text-ink-500">Roommates</p>
            <p className="font-bold text-ink-900">{allocation.roommate_names.join(", ") || "None"}</p>
          </div>
          <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4">
            <p className="text-xs text-ink-500">Warden</p>
            <p className="font-bold text-ink-900">{allocation.warden_name}</p>
          </div>
          <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4 sm:col-span-2">
            <p className="text-xs text-ink-500">Curfew Time</p>
            <p className="font-bold text-ink-900">{allocation.curfew_time}</p>
          </div>
        </div>
      </div>

      {/* Gate Passes */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-ink-900 flex items-center gap-2">
            <Key size={18} className="text-blue-600" /> Gate Passes
          </h3>
          <Button onClick={() => setOpenGatePassModal(true)}>
            <Key size={16} className="mr-2" /> Request Gate Pass
          </Button>
        </div>
        <DataTable<HostelPass>
          rows={passes ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No gate passes"
          columns={[
            { key: "pass_type", header: "Type", render: (r) => <StatusBadgeWrapper status={r.pass_type} /> },
            { key: "from_date", header: "From", render: (r) => format(parseISO(r.from_date), "PP") },
            { key: "to_date", header: "To", render: (r) => format(parseISO(r.to_date), "PP") },
            { key: "reason", header: "Reason", className: "min-w-[200px]" },
            { key: "status", header: "Status", render: (r) => <StatusBadgeWrapper status={r.status} /> },
            { key: "created_at", header: "Requested", render: (r) => format(parseISO(r.created_at), "PP") },
            { key: "actions", header: "", className: "w-28",
              render: (r) => r.status === "APPROVED" && r.qr_payload && (
                <Button variant="ghost" size="sm" onClick={() => { /* show QR modal */ }} className="p-1">
                  <QrCode size={14} />
                </Button>
              )},
          ] as DataTableColumn<HostelPass>[]}
        />
      </section>

      {/* Mess Menu */}
      <section className="mt-6">
        <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2">
          <Utensils size={18} className="text-amber-600" /> Weekly Mess Menu
        </h3>
        <div className="overflow-x-auto rounded-lg border border-ink-900/10">
          <table className="w-full text-sm campus-table">
            <thead className="bg-limestone-50">
              <tr>
                <th className="p-3 font-semibold text-ink-900">Day</th>
                <th className="p-3 font-semibold text-ink-900">Breakfast</th>
                <th className="p-3 font-semibold text-ink-900">Lunch</th>
                <th className="p-3 font-semibold text-ink-900">Snacks</th>
                <th className="p-3 font-semibold text-ink-900">Dinner</th>
              </tr>
            </thead>
            <tbody>
              {menu?.map((m) => (
                <tr key={m.day} className="border-t border-ink-900/10">
                  <td className="p-3 font-medium text-ink-900">{m.day}</td>
                  <td className="p-3 text-ink-700">{m.breakfast}</td>
                  <td className="p-3 text-ink-700">{m.lunch}</td>
                  <td className="p-3 text-ink-700">{m.snacks}</td>
                  <td className="p-3 text-ink-700">{m.dinner}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(!menu || menu.length === 0) && (
          <div className="text-center py-8 text-ink-500">
            <Utensils size={32} className="mx-auto mb-2 text-ink-300" />
            <p>Mess menu not available</p>
          </div>
        )}
      </section>

      {/* Maintenance Complaints */}
      <section className="mt-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-ink-900 flex items-center gap-2">
            <Wrench size={18} className="text-blue-600" /> Maintenance Complaints
          </h3>
          <Button onClick={() => setOpenComplaintModal(true)}>
            <Wrench size={16} className="mr-2" /> Raise Complaint
          </Button>
        </div>
        <DataTable<MaintenanceComplaint>
          rows={complaints ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No complaints"
          columns={[
            { key: "title", header: "Title" },
            { key: "category", header: "Category", render: (r) => <StatusBadgeWrapper status={r.category} /> },
            { key: "description", header: "Description", className: "min-w-[200px]" },
            { key: "status", header: "Status", render: (r) => <StatusBadgeWrapper status={r.status} /> },
            { key: "created_at", header: "Reported", render: (r) => format(parseISO(r.created_at), "PP") },
            { key: "resolved_at", header: "Resolved", render: (r) => r.resolved_at ? format(parseISO(r.resolved_at), "PP") : "—" },
          ] as DataTableColumn<MaintenanceComplaint>[]}
        />
      </section>

      {/* Gate Pass Modal */}
      <DetailDrawer open={openGatePassModal} title="Request Gate Pass" onClose={() => setOpenGatePassModal(false)}>
        <form onSubmit={(e) => { e.preventDefault(); /* createPassMutation.mutate(gatePassForm) */ }} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Pass Type</label>
            <Select value={gatePassForm.pass_type} onValueChange={(v: string) => setGatePassForm({ ...gatePassForm, pass_type: v })} className="w-full">
              <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="DAY">Day Pass</SelectItem>
                <SelectItem value="NIGHT">Night Pass</SelectItem>
                <SelectItem value="WEEKEND">Weekend Pass</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1">From Date</label>
              <Input type="date" value={gatePassForm.from_date} onChange={(e) => setGatePassForm({ ...gatePassForm, from_date: e.target.value })} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1">To Date</label>
              <Input type="date" value={gatePassForm.to_date} onChange={(e) => setGatePassForm({ ...gatePassForm, to_date: e.target.value })} required />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Reason</label>
            <Textarea value={gatePassForm.reason} onChange={(e) => setGatePassForm({ ...gatePassForm, reason: e.target.value })} rows={3} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenGatePassModal(false)}>Cancel</Button>
            <Button type="submit">Submit Request</Button>
          </div>
        </form>
      </DetailDrawer>

      {/* Complaint Modal */}
      <DetailDrawer open={openComplaintModal} title="Raise Maintenance Complaint" onClose={() => setOpenComplaintModal(false)}>
        <form onSubmit={(e) => { e.preventDefault(); /* createComplaintMutation.mutate(complaintForm) */ }} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Title</label>
            <Input value={complaintForm.title} onChange={(e) => setComplaintForm({ ...complaintForm, title: e.target.value })} required placeholder="e.g., AC not working in Room 101" />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Category</label>
            <Select value={complaintForm.category} onValueChange={(v: string) => setComplaintForm({ ...complaintForm, category: v })} className="w-full">
              <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ELECTRICAL">Electrical</SelectItem>
                <SelectItem value="PLUMBING">Plumbing</SelectItem>
                <SelectItem value="CARPENTRY">Carpentry</SelectItem>
                <SelectItem value="HVAC">HVAC / AC</SelectItem>
                <SelectItem value="OTHER">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Description</label>
            <Textarea value={complaintForm.description} onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })} rows={4} required placeholder="Describe the issue in detail..." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenComplaintModal(false)}>Cancel</Button>
            <Button type="submit">Submit Complaint</Button>
          </div>
        </form>
      </DetailDrawer>
    </div>
  );
}

function TransportTab({ institutionId }: { institutionId: number }) {
  const { data: assignment } = useQuery({
    queryKey: ["student-transport-me", institutionId],
    queryFn: () => api.get<TransportAssignment>(`${ROOT(institutionId)}/transport/me`).then((r) => r.data).catch(() => null),
    enabled: !!institutionId,
  });
  const { data: alerts } = useQuery({
    queryKey: ["student-transport-alerts", institutionId],
    queryFn: () => api.get<TransportAlert[]>(`${ROOT(institutionId)}/transport/alerts`).then((r) => r.data).catch(() => []),
    enabled: !!institutionId,
  });

  if (!assignment) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-ink-900/10 bg-limestone-50 p-8 text-center">
          <Bus size={48} className="mx-auto mb-4 text-ink-300" />
          <h3 className="text-lg font-semibold text-ink-900 mb-2">No Transport Allocation</h3>
          <p className="text-ink-500 mb-4">You are not currently assigned a bus route.</p>
          <Button variant="outline" onClick={() => { /* navigate to transport application */ }}>
            <Bus size={16} className="mr-2" /> Apply for Campus Bus
          </Button>
        </div>
        <div className="rounded-xl border border-ink-900/10 bg-white p-6">
          <h3 className="font-semibold text-ink-900 mb-4">Transport Facilities</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4 text-center">
              <MapPin size={24} className="mx-auto mb-2 text-blue-600" />
              <p className="font-medium text-ink-900">Multiple Routes</p>
              <p className="text-sm text-ink-500">Covering major city areas</p>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4 text-center">
              <Bell size={24} className="mx-auto mb-2 text-amber-600" />
              <p className="font-medium text-ink-900">Live Tracking</p>
              <p className="text-sm text-ink-500">Real-time bus location</p>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4 text-center">
              <ShieldCheck size={24} className="mx-auto mb-2 text-emerald-600" />
              <p className="font-medium text-ink-900">Safety First</p>
              <p className="text-sm text-ink-500">Trained drivers, attendants</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const activeAlerts = alerts?.filter((a) => !a.valid_until || !isPast(parseISO(a.valid_until))) ?? [];

  return (
    <div className="space-y-6">
      {/* Active Alerts Banner */}
      {activeAlerts.length > 0 && (
        <div className="rounded-xl border-2 border-amber-200 bg-amber-50 p-4">
          <h3 className="font-semibold text-amber-800 mb-2 flex items-center gap-2">
            <Bell size={20} /> Live Transport Alerts
          </h3>
          <div className="space-y-2">
            {activeAlerts.map((alert) => (
              <div key={alert.id} className={`rounded-lg p-3 ${alert.severity === "CRITICAL" ? "border-2 border-rose-300 bg-rose-50" : alert.severity === "WARNING" ? "border border-amber-300 bg-amber-50" : "border border-blue-300 bg-blue-50"}`}>
                <div className="flex items-start gap-2">
                  <div className={`rounded-full p-1.5 ${alert.severity === "CRITICAL" ? "bg-rose-100" : alert.severity === "WARNING" ? "bg-amber-100" : "bg-blue-100"}`}>
                    <Bell size={16} className={`${alert.severity === "CRITICAL" ? "text-rose-600" : alert.severity === "WARNING" ? "text-amber-600" : "text-blue-600"}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-ink-900">{alert.route_name} — {alert.type}</p>
                    <p className="text-sm text-ink-700">{alert.message}</p>
                  </div>
                  <StatusBadgeWrapper status={alert.severity} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bus Pass Card */}
      <div className="rounded-xl border border-ink-900/10 bg-white overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-blue-600 to-blue-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-white/20 p-2">
              <Bus size={28} />
            </div>
            <div>
              <h3 className="font-semibold">Digital Bus Pass</h3>
              <p className="text-sm opacity-90">{assignment.route_name} ({assignment.route_code})</p>
            </div>
          </div>
          <StatusBadgeWrapper status={assignment.status} />
        </div>
        <div className="p-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4">
            <p className="text-xs text-ink-500">Route</p>
            <p className="font-bold text-ink-900">{assignment.route_name}</p>
          </div>
          <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4">
            <p className="text-xs text-ink-500">Vehicle</p>
            <p className="font-bold text-ink-900">{assignment.vehicle_no}</p>
          </div>
          <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4">
            <p className="text-xs text-ink-500">Driver</p>
            <p className="font-bold text-ink-900">{assignment.driver_name}</p>
            <p className="text-xs text-ink-500">{assignment.driver_phone}</p>
          </div>
          <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4">
            <p className="text-xs text-ink-500">Attendant</p>
            <p className="font-bold text-ink-900">{assignment.attendant_name}</p>
            <p className="text-xs text-ink-500">{assignment.attendant_phone}</p>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-ink-900/10">
          <h4 className="font-medium text-ink-900 mb-3">Route Stops & Timings</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm campus-table">
<thead>
                <tr className="text-xs text-ink-500">
                  <th className="p-2 text-left">Stop</th>
                  <th className="p-2 text-left">Time</th>
                  <th className="p-2 text-left">Order</th>
                </tr>
              </thead>
              <tbody>
                {assignment.stops.sort((a, b) => a.order - b.order).map((stop) => (
                  <tr key={stop.stop_name} className="border-t border-ink-900/10">
                    <td className="p-2 text-ink-900">{stop.stop_name}</td>
                    <td className="p-2 text-ink-700 tabular-nums">{stop.stop_time}</td>
                    <td className="p-2 text-ink-500 text-center">{stop.order}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="px-6 py-4 bg-limestone-50 border-t border-ink-900/10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-white p-2 border border-ink-900/10">
                <QrCode size={48} className="text-ink-900" />
              </div>
              <div>
                <p className="font-medium text-ink-900">QR Bus Pass</p>
                <p className="text-xs text-ink-500">Show this to the driver/conductor</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer size={14} className="mr-1" /> Print Pass
              </Button>
              <Button variant="outline" size="sm">
                <Download size={14} className="mr-1" /> Download
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Stop Change / Cancellation Modal could go here */}
    </div>
  );
}

function LibraryTab({ institutionId }: { institutionId: number }) {
  const { data: borrows } = useQuery({
    queryKey: ["student-library-borrows", institutionId],
    queryFn: () => api.get<LibraryBorrow[]>(`${ROOT(institutionId)}/library`).then((r) => r.data),
    enabled: !!institutionId,
  });
  const { data: catalog } = useQuery({
    queryKey: ["library-catalog", institutionId],
    queryFn: () => api.get<LibraryBook[]>(`${ROOT(institutionId)}/library/catalog`).then((r) => r.data).catch(() => []),
    enabled: !!institutionId,
  });
  const queryClient = useQueryClient();

  const reserveMutation = useMutation({
    mutationFn: (bookId: number) => api.post(`${ROOT(institutionId)}/library/reserve`, { book_id: bookId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student-library-borrows", institutionId] });
      queryClient.invalidateQueries({ queryKey: ["library-catalog", institutionId] });
    },
  });

  return (
    <div className="space-y-6">
      {/* Currently Borrowed */}
      <section>
        <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2">
          <BookOpen size={18} className="text-blue-600" /> Currently Borrowed
        </h3>
        <DataTable<LibraryBorrow>
          rows={borrows?.filter((b) => b.status !== "RETURNED") ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No books currently borrowed"
          columns={[
            { key: "book_title", header: "Book", className: "min-w-[200px]" },
            { key: "author", header: "Author", className: "w-40" },
            { key: "isbn", header: "ISBN", className: "w-40 font-mono text-xs" },
            { key: "issued_at", header: "Issued", render: (r) => format(parseISO(r.issued_at), "PP") },
            { key: "due_at", header: "Due", className: "w-36 tabular-nums",
              render: (r) => {
                const overdue = isPast(parseISO(r.due_at)) && r.status !== "RETURNED";
                return (
                  <span className={overdue ? "text-rose-600 font-bold" : "text-ink-900"}>
                    {format(parseISO(r.due_at), "PP")}
                    {overdue && <AlertCircle size={12} className="ml-1 inline text-rose-500" />}
                  </span>
                );
              },
            },
            { key: "fine_amount", header: "Fine", className: "w-24 tabular-nums text-right",
              render: (r) => r.fine_amount > 0 ? <span className="text-rose-600 font-bold">₹{r.fine_amount.toLocaleString()}</span> : <span className="text-emerald-600">—</span> },
            { key: "status", header: "Status", render: (r) => <StatusBadgeWrapper status={r.status} /> },
          ] as DataTableColumn<LibraryBorrow>[]}
        />
      </section>

      {/* Borrow History */}
      <section>
        <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2">
          <Clock size={18} className="text-amber-600" /> Borrow History
        </h3>
        <DataTable<LibraryBorrow>
          rows={borrows?.filter((b) => b.status === "RETURNED") ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No returned books"
          columns={[
            { key: "book_title", header: "Book", className: "min-w-[200px]" },
            { key: "author", header: "Author", className: "w-40" },
            { key: "issued_at", header: "Issued", render: (r) => format(parseISO(r.issued_at), "PP") },
            { key: "returned_at", header: "Returned", render: (r) => format(parseISO(r.returned_at || ""), "PP") },
            { key: "fine_amount", header: "Fine Paid", className: "w-24 tabular-nums text-right",
              render: (r) => r.fine_amount > 0 ? `₹${r.fine_amount.toLocaleString()}` : "—" },
          ] as DataTableColumn<LibraryBorrow>[]}
        />
      </section>

      {/* Catalog & Reserve */}
      <section>
        <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2">
          <Book size={18} className="text-emerald-600" /> Library Catalog
        </h3>
        <DataTable<LibraryBook>
          rows={catalog ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No books in catalog"
          columns={[
            { key: "title", header: "Title", className: "min-w-[200px]" },
            { key: "author", header: "Author", className: "w-40" },
            { key: "category", header: "Category", render: (r) => <StatusBadgeWrapper status={r.category} /> },
            { key: "isbn", header: "ISBN", className: "w-40 font-mono text-xs" },
            { key: "availability", header: "Availability", className: "w-36",
              render: (r) => r.available_copies > 0
                ? <span className="text-emerald-600 font-medium">{r.available_copies} / {r.total_copies} available</span>
                : <span className="text-rose-600 font-medium">0 / {r.total_copies} (Reserved)</span> },
            { key: "actions", header: "", className: "w-28",
              render: (r) => r.available_copies > 0 && (
                <Button size="sm" variant="outline" onClick={() => reserveMutation.mutate(r.id)} className="w-full justify-center" disabled={reserveMutation.isPending}>
                  {reserveMutation.isPending ? "Reserving..." : "Reserve"}
                </Button>
              )},
          ] as DataTableColumn<LibraryBook>[]}
        />
      </section>
    </div>
  );
}

export function StudentServices() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  const institutionId = ws?.institutionId;

  if (loading || !institutionId) return <WorkspaceFrame role={role} ws={ws} loading={loading} title="Campus Services" subtitle="Loading..." />;

  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      title="Campus Services"
      subtitle="Hostel, Transport and Library — your room, route and issued books."
    >
      <Tabs defaultValue="hostel" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="hostel"><Home size={16} className="mr-2" /> My Hostel</TabsTrigger>
          <TabsTrigger value="transport"><Bus size={16} className="mr-2" /> My Transport</TabsTrigger>
          <TabsTrigger value="library"><Book size={16} className="mr-2" /> Library</TabsTrigger>
        </TabsList>
        <TabsContent value="hostel" className="mt-4">
          <HostelTab institutionId={institutionId} />
        </TabsContent>
        <TabsContent value="transport" className="mt-4">
          <TransportTab institutionId={institutionId} />
        </TabsContent>
        <TabsContent value="library" className="mt-4">
          <LibraryTab institutionId={institutionId} />
        </TabsContent>
      </Tabs>
    </WorkspaceFrame>
  );
}