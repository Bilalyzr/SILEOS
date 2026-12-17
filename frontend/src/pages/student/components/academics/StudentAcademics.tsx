/**
 * Student Academics — /student/academics
 * 3 tabs: Weekly Timetable, Attendance Tracker, Academic Calendar & Leave/OD
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as SelectPrimitive from "@radix-ui/react-select";
import { WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { usePermission } from "@/auth/rbac/usePermission";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar, FileText, ChevronDown, ChevronUp, AlertCircle, CheckCircle, Clock, CalendarDays, BookOpen, DoorOpen, User } from "lucide-react";
import { api } from "@/api/axios";
import { format, startOfWeek, addDays, isSameDay, parseISO } from "date-fns";

const ROOT = (iid: number) => `/institutions/${iid}/student`;

interface TimetableSlot {
  id: number;
  day_of_week: number;
  period_no: number;
  start_time: string;
  end_time: string;
  course_id: number;
  course_name: string;
  faculty_name: string;
  room_no: string;
  status: "REGULAR" | "SUBSTITUTE" | "CANCELLED";
  effective_from?: string;
  effective_to?: string;
}

interface AttendanceSummary {
  id: number;
  course_id: number;
  course_code: string;
  course_name: string;
  total_sessions: number;
  attended_sessions: number;
  od_excused_sessions: number;
  percentage: number;
  min_required_pct: number;
  status: "SAFE" | "WARNING" | "AT_RISK";
  classes_needed_to_recover: number;
  last_calculated_at: string;
}

interface LeaveRequest {
  id: number;
  leave_type: "MEDICAL" | "PERSONAL" | "ON_DUTY_EVENT";
  from_date: string;
  to_date: string;
  reason: string;
  attachment_url?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewed_by?: number;
  review_remark?: string;
  reviewed_at?: string;
  created_at: string;
  updated_at: string;
}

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

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function StatusBadgeWrapper({ status }: { status: string }) {
  const display = status === "ON_DUTY_EVENT" ? "ON_DUTY" : status;
  return <StatusBadge status={display} />;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={`flex min-h-[80px] w-full rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none focus:ring-1 focus:ring-ink-900/10 ${className || ""}`}
      {...props}
    />
  )
);
Textarea.displayName = "Textarea";

const Select = React.forwardRef<HTMLSelectElement, SelectPrimitive.SelectProps>(
  ({ className, children, ...props }, ref) => (
    <SelectPrimitive.Root {...props} ref={ref}>
      <SelectPrimitive.Trigger className={`flex h-10 w-full items-center justify-between rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none focus:ring-1 focus:ring-ink-900/10 ${className || ""}`}>
        <SelectPrimitive.Value placeholder={props.placeholder} />
        <SelectPrimitive.Icon><ChevronDown size={16} /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content className="relative z-50 min-w-[8rem] max-h-96 rounded-lg border border-ink-900/15 bg-white p-1 shadow-lg focus:outline-none">
          <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
);
Select.displayName = SelectPrimitive.Root.displayName;

const SelectItem = ({ value, children, disabled }: SelectPrimitive.SelectItemProps) => (
  <SelectPrimitive.Item value={value} disabled={disabled} className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900 data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
      <SelectPrimitive.ItemIndicator><CheckCircle size={12} /></SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
);

function WeeklyTimetable({ institutionId }: { institutionId: number }) {
  const { data: timetable } = useQuery({
    queryKey: ["student-timetable", institutionId],
    queryFn: () => api.get<TimetableSlot[]>(`${ROOT(institutionId)}/timetable`).then((r) => r.data),
    enabled: !!institutionId,
  });

  const today = new Date().getDay(); // 0=Sun, 1=Mon...
  const todayIndex = today === 0 ? 6 : today - 1; // Convert to 0=Mon

  const slotsByDay = React.useMemo(() => {
    const byDay: Record<number, TimetableSlot[]> = {};
    for (let d = 0; d < 6; d++) byDay[d] = [];
    timetable?.forEach((slot) => {
      if (slot.day_of_week >= 0 && slot.day_of_week <= 5) {
        byDay[slot.day_of_week].push(slot);
      }
    });
    Object.keys(byDay).forEach((d) => {
      byDay[Number(d)].sort((a, b) => a.period_no - b.period_no);
    });
    return byDay;
  }, [timetable]);

  const allPeriods = React.useMemo(() => {
    const periods = new Set<number>();
    timetable?.forEach((s) => periods.add(s.period_no));
    return Array.from(periods).sort((a, b) => a - b);
  }, [timetable]);

  const isCurrentOrNext = (slot: TimetableSlot) => {
    const now = new Date();
    const slotDay = slot.day_of_week;
    const dayDiff = (slotDay - todayIndex + 7) % 7;
    const slotDate = addDays(startOfWeek(now, { weekStartsOn: 1 }), dayDiff);
    if (!isSameDay(slotDate, now)) return false;
    const [startH, startM] = slot.start_time.split(":").map(Number);
    const slotStart = new Date(slotDate);
    slotStart.setHours(startH, startM, 0, 0);
    return slotStart >= now;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-500">
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-100 text-emerald-800">
          <CheckCircle size={10} /> Today
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-100 text-amber-800">
          <Clock size={10} /> Current / Next
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-ink-100 text-ink-800">
          <DoorOpen size={10} /> Substitute
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-100 text-rose-800">
          <AlertCircle size={10} /> Cancelled
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-ink-900/10">
        <table className="w-full text-sm campus-table">
          <thead className="bg-limestone-50">
            <tr>
              <th className="p-3 font-semibold text-ink-900 w-24">Period</th>
              {DAYS.slice(0, 6).map((day, idx) => (
                <th key={day} className={`p-3 font-semibold text-ink-900 ${idx === todayIndex ? "bg-emerald-50" : ""}`}>
                  {day} {idx === todayIndex && <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">Today</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {allPeriods.map((period) => (
              <tr key={period} className="border-t border-ink-900/10">
                <td className="p-2 font-medium text-ink-700 w-24">Period {period}</td>
                {DAYS.slice(0, 6).map((_, dayIdx) => {
                  const slot = slotsByDay[dayIdx]?.find((s) => s.period_no === period);
                  if (!slot) return <td key={dayIdx} className="p-2 text-ink-400 text-center">—</td>;
                  const current = isCurrentOrNext(slot);
                  return (
                    <td key={dayIdx} className={`p-2 ${dayIdx === todayIndex ? "bg-emerald-50/50" : ""} ${current ? "ring-2 ring-amber-300" : ""}`}>
                      <div className="space-y-1">
                        <div className="font-medium text-ink-900 truncate">{slot.course_name}</div>
                        <div className="text-xs text-ink-500 truncate">ID: {slot.course_id}</div>
                        <div className="text-xs text-ink-400 flex items-center gap-1">
                          <User size={10} /> {slot.faculty_name || "—"}
                        </div>
                        <div className="text-xs text-ink-400 flex items-center gap-1">
                          <DoorOpen size={10} /> {slot.room_no || "—"}
                        </div>
                        <div className="flex items-center gap-1 mt-1">
                          <StatusBadgeWrapper status={slot.status} />
                        </div>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(!timetable || timetable.length === 0) && (
        <div className="text-center py-12 text-ink-500">
          <CalendarDays size={48} className="mx-auto mb-3 text-ink-300" />
          <p>No timetable slots found</p>
        </div>
      )}
    </div>
  );
}

function AttendanceTracker({ institutionId }: { institutionId: number }) {
  const { data: attendance } = useQuery({
    queryKey: ["student-attendance", institutionId],
    queryFn: () => api.get<AttendanceSummary[]>(`${ROOT(institutionId)}/attendance`).then((r) => r.data),
    enabled: !!institutionId,
  });

  const [openDrawer, setOpenDrawer] = React.useState<AttendanceSummary | null>(null);
  const overallPct = attendance?.length ? attendance.reduce((a, b) => a + b.percentage, 0) / attendance.length : 0;
  const totalAttended = attendance?.reduce((a, b) => a + b.attended_sessions, 0) || 0;
  const totalSessions = attendance?.reduce((a, b) => a + b.total_sessions, 0) || 0;
  const totalOD = attendance?.reduce((a, b) => a + b.od_excused_sessions, 0) || 0;
  const below75 = attendance?.filter((a) => a.percentage < 75).length || 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-lg border border-ink-900/10 bg-white p-4">
          <p className="text-xs text-ink-500">Overall %</p>
          <p className="text-2xl font-bold tabular-nums text-ink-900">{overallPct.toFixed(1)}%</p>
        </div>
        <div className="rounded-lg border border-ink-900/10 bg-white p-4">
          <p className="text-xs text-ink-500">Classes Attended / Total</p>
          <p className="text-2xl font-bold tabular-nums text-ink-900">{totalAttended} / {totalSessions}</p>
        </div>
        <div className="rounded-lg border border-ink-900/10 bg-white p-4">
          <p className="text-xs text-ink-500">OD / Medical Excused</p>
          <p className="text-2xl font-bold tabular-nums text-ink-900">{totalOD}</p>
        </div>
        <div className="rounded-lg border border-ink-900/10 bg-white p-4">
          <p className="text-xs text-ink-500">Subjects Below 75%</p>
          <p className="text-2xl font-bold tabular-nums text-rose-600">{below75}</p>
        </div>
        <div className="rounded-lg border border-ink-900/10 bg-white p-4">
          <p className="text-xs text-ink-500">Status</p>
          <StatusBadgeWrapper status={overallPct >= 80 ? "SAFE" : overallPct >= 70 ? "WARNING" : "AT_RISK"} />
        </div>
      </div>

      <div className="space-y-3">
        {attendance?.map((subj) => {
          const pct = subj.percentage;
          const barColor = pct >= 80 ? "bg-emerald-500" : pct >= 75 ? "bg-amber-500" : "bg-rose-500";
          return (
            <div
              key={subj.id}
              className="rounded-lg border border-ink-900/10 bg-white p-4 hover:border-ink-900/20 transition-colors cursor-pointer"
              onClick={() => setOpenDrawer(subj)}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-ink-900 truncate">{subj.course_name}</div>
                  <div className="text-xs text-ink-500">{subj.course_code}</div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="w-32 h-2 rounded-full bg-ink-100 overflow-hidden">
                    <div className={`h-full ${barColor} transition-all`} style={{ width: `${Math.min(pct, 100)}%` }} />
                  </div>
                  <StatusBadgeWrapper status={subj.status} />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-600">
                <span><strong>{subj.attended_sessions}</strong> / {subj.total_sessions} sessions</span>
                <span>{subj.od_excused_sessions} OD/Excused</span>
                {subj.classes_needed_to_recover > 0 && (
                  <span className="text-rose-600 font-medium">
                    Attend next {subj.classes_needed_to_recover} class{subj.classes_needed_to_recover > 1 ? "es" : ""} to reach 75%
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <DetailDrawer
        open={!!openDrawer}
        title={openDrawer?.course_name || "Attendance Details"}
        onClose={() => setOpenDrawer(null)}
      >
        {openDrawer && (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
                <p className="text-xs text-ink-500">Total Sessions</p>
                <p className="font-bold text-ink-900">{openDrawer.total_sessions}</p>
              </div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
                <p className="text-xs text-ink-500">Attended</p>
                <p className="font-bold text-emerald-600">{openDrawer.attended_sessions}</p>
              </div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
                <p className="text-xs text-ink-500">OD/Excused</p>
                <p className="font-bold text-slate-600">{openDrawer.od_excused_sessions}</p>
              </div>
            </div>
            <p className="text-sm text-ink-500">
              Minimum required: <strong className="text-ink-900">{openDrawer.min_required_pct}%</strong>
            </p>
            <p className="text-sm text-ink-500">
              Last calculated: <strong className="text-ink-900">{format(parseISO(openDrawer.last_calculated_at), "PPp")}</strong>
            </p>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

function AcademicCalendarLeave({ institutionId }: { institutionId: number }) {
  const { data: notices } = useQuery({
    queryKey: ["student-notices", institutionId],
    queryFn: () => api.get<CampusNotice[]>(`${ROOT(institutionId)}/notices`, { params: { category: "ACADEMIC", limit: 20 } }).then((r) => r.data),
    enabled: !!institutionId,
  });
  const { data: leaves } = useQuery({
    queryKey: ["student-leaves", institutionId],
    queryFn: () => api.get<LeaveRequest[]>(`${ROOT(institutionId)}/leave`).then((r) => r.data),
    enabled: !!institutionId,
  });
  const [openModal, setOpenModal] = React.useState(false);
  const [form, setForm] = React.useState({ leave_type: "MEDICAL", from_date: "", to_date: "", reason: "", attachment_url: "" });
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post(`${ROOT(institutionId)}/leave`, form);
      setOpenModal(false);
      setForm({ leave_type: "MEDICAL", from_date: "", to_date: "", reason: "", attachment_url: "" });
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section>
        <h3 className="font-semibold text-ink-900 mb-3">Upcoming Academic Events</h3>
        <DataTable<CampusNotice>
          rows={notices ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No academic events"
          columns={[
            { key: "published_at", header: "Date", render: (r) => format(parseISO(r.published_at), "PP") },
            { key: "title", header: "Event" },
            { key: "category", header: "Category", render: (r) => <StatusBadgeWrapper status={r.category} /> },
            { key: "priority", header: "Priority", render: (r) => <StatusBadgeWrapper status={r.priority} /> },
          ] as DataTableColumn<CampusNotice>[]}
        />
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-ink-900">My Leave / OD Requests</h3>
          <Button onClick={() => setOpenModal(true)}><FileText size={16} className="mr-2" /> Apply Leave / OD</Button>
        </div>
        <DataTable<LeaveRequest>
          rows={leaves ?? []}
          rowKey={(r) => r.id}
          emptyTitle="No leave requests"
          columns={[
            { key: "leave_type", header: "Type", render: (r) => <StatusBadgeWrapper status={r.leave_type} /> },
            { key: "from_date", header: "From", render: (r) => format(parseISO(r.from_date), "PP") },
            { key: "to_date", header: "To", render: (r) => format(parseISO(r.to_date), "PP") },
            { key: "status", header: "Status", render: (r) => <StatusBadgeWrapper status={r.status} /> },
            { key: "reviewed_at", header: "Reviewed", render: (r) => r.reviewed_at ? format(parseISO(r.reviewed_at), "PP") : "—" },
            { key: "review_remark", header: "Remark", render: (r) => r.review_remark || "—" },
          ] as DataTableColumn<LeaveRequest>[]}
        />
      </section>

      <DetailDrawer open={openModal} title="Apply Leave / On-Duty" onClose={() => setOpenModal(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Type</label>
            <Select defaultValue={form.leave_type} onValueChange={(v: string) => setForm({ ...form, leave_type: v })}>
              <SelectPrimitive.Trigger><SelectPrimitive.Placeholder>Select type</SelectPrimitive.Placeholder></SelectPrimitive.Trigger>
              <SelectPrimitive.Portal>
                <SelectPrimitive.Content className="relative z-50 min-w-[8rem] max-h-96 rounded-lg border border-ink-900/15 bg-white p-1 shadow-lg focus:outline-none">
                  <SelectPrimitive.Viewport className="p-1">
                    <SelectItem value="MEDICAL">Medical</SelectItem>
                    <SelectItem value="PERSONAL">Personal</SelectItem>
                    <SelectItem value="ON_DUTY_EVENT">On-Duty Event</SelectItem>
                  </SelectPrimitive.Viewport>
                </SelectPrimitive.Content>
              </SelectPrimitive.Portal>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1">From Date</label>
              <Input type="date" value={form.from_date} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, from_date: e.target.value })} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1">To Date</label>
              <Input type="date" value={form.to_date} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, to_date: e.target.value })} required />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Reason</label>
            <Textarea value={form.reason} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setForm({ ...form, reason: e.target.value })} rows={3} required />
          </div>
          <div>
            <label className="block text-sm font-medium text-ink-700 mb-1">Attachment URL (optional)</label>
            <Input value={form.attachment_url} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, attachment_url: e.target.value })} placeholder="https://..." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenModal(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? "Submitting..." : "Submit"}</Button>
          </div>
        </form>
      </DetailDrawer>
    </div>
  );
}

export function StudentAcademics() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  const institutionId = ws?.institutionId;

  if (loading || !institutionId) return <WorkspaceFrame role={role} ws={ws} loading={loading} title="My Academics" subtitle="Loading..." />;

  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      title="My Academics"
      subtitle="Personal timetable, subject-wise attendance and the academic calendar."
    >
      <Tabs.Root defaultValue="timetable" className="w-full">
        <Tabs.List className="grid w-full grid-cols-3">
          <Tabs.Trigger value="timetable"><CalendarDays size={16} className="mr-2" /> Weekly Timetable</Tabs.Trigger>
          <Tabs.Trigger value="attendance"><BookOpen size={16} className="mr-2" /> Attendance Tracker</Tabs.Trigger>
          <Tabs.Trigger value="calendar"><Calendar size={16} className="mr-2" /> Calendar & Leave/OD</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="timetable" className="mt-4">
          <WeeklyTimetable institutionId={institutionId} />
        </Tabs.Content>
        <Tabs.Content value="attendance" className="mt-4">
          <AttendanceTracker institutionId={institutionId} />
        </Tabs.Content>
        <Tabs.Content value="calendar" className="mt-4">
          <AcademicCalendarLeave institutionId={institutionId} />
        </Tabs.Content>
      </Tabs.Root>
    </WorkspaceFrame>
  );
}