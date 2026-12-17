/**
 * Student Exams — /student/exams
 * 4 tabs: Exam Schedule, Hall Ticket, Published Results, Re-evaluation Requests
 */
import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
import { Textarea } from "@/components/ui/textarea";
import { Calendar, FileText, AlertCircle, CheckCircle, Clock, CalendarDays, BookOpen, DoorOpen, User, Download, File, CreditCard, QrCode, Print, RefreshCw, Eye, ShieldCheck, ShieldAlert } from "lucide-react";
import { api } from "@/api/axios";
import { format, parseISO, isPast, differenceInDays } from "date-fns";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area, Line, Cell
} from "recharts";

const ROOT = (iid: number) => `/institutions/${iid}/student`;

interface ExamSchedule {
  id: number;
  exam_id: number;
  exam_name: string;
  course_code: string;
  course_name: string;
  date: string;
  start_time: string;
  end_time: string;
  hall_no: string;
  seat_no: string;
}

interface HallTicketStatus {
  attendance_pct: number;
  attendance_cleared: boolean;
  has_condonation: boolean;
  finance_cleared: boolean;
  finance_balance_due: number;
  is_eligible: boolean;
  block_reasons: string[];
  ticket_number?: string;
  qr_payload?: string;
  computed_at?: string;
}

interface StudentResult {
  id: number;
  term_label: string;
  sgpa: number;
  cgpa: number;
  result_status: "PASS" | "ARREAR" | "WITHHELD";
  subjects: Array<{
    course_code: string;
    course_name: string;
    internal: number;
    external: number;
    total: number;
    grade: string;
    grade_points: number;
    credits: number;
  }>;
  published_at?: string;
}

interface ReevaluationRequest {
  id: number;
  result_id: number;
  course_id: number;
  course_code: string;
  course_name: string;
  reason: string;
  fee_invoice_id?: number;
  status: "SUBMITTED" | "IN_REVIEW" | "COMPLETED" | "REJECTED";
  updated_marks?: number;
  requested_at: string;
  reviewed_at?: string;
  reviewed_by?: number;
  review_remark?: string;
}

interface ExamCycle {
  id: number;
  name: string;
  academic_year: string;
  starts_on: string;
  ends_on: string;
  status: string;
}

function StatusBadgeWrapper({ status }: { status: string }) {
  const display = status === "ON_DUTY_EVENT" ? "ON_DUTY" : status;
  return <StatusBadge status={display} />;
}

function ExamScheduleTab({ institutionId }: { institutionId: number }) {
  const { data: exams } = useQuery({
    queryKey: ["student-exam-schedule", institutionId],
    queryFn: () => api.get<ExamSchedule[]>(`${ROOT(institutionId)}/exams`).then((r) => r.data),
    enabled: !!institutionId,
  });

  return (
    <div className="space-y-4">
      <DataTable<ExamSchedule>
        rows={exams ?? []}
        rowKey={(r) => r.id}
        loading={!exams}
        emptyTitle="No exams scheduled"
        emptyDescription="Exam schedule will appear here once published."
        columns={[
          {
            key: "date", header: "Date", className: "w-40 tabular-nums",
            render: (r) => {
              const daysLeft = differenceInDays(parseISO(r.date), new Date());
              return (
                <div>
                  <div className="font-medium text-ink-900">{format(parseISO(r.date), "PP")}</div>
                  <div className="text-xs text-ink-500">{format(parseISO(r.date), "EEEE")}</div>
                  {daysLeft >= 0 && daysLeft <= 7 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-800 mt-1">
                      <Clock size={10} /> {daysLeft === 0 ? "Today" : `${daysLeft}d left`}
                    </span>
                  )}
                </div>
              );
            },
          },
          {
            key: "time", header: "Session", className: "w-36",
            render: (r) => (
              <div className="text-sm text-ink-900">{r.start_time} – {r.end_time}</div>
            ),
          },
          {
            key: "course", header: "Course", className: "min-w-[200px]",
            render: (r) => (
              <div>
                <p className="font-medium text-ink-900 truncate">{r.course_name}</p>
                <p className="text-xs text-ink-500">{r.course_code}</p>
                <p className="text-xs text-ink-400">{r.exam_name}</p>
              </div>
            ),
          },
          {
            key: "hall_no", header: "Exam Hall", className: "w-32",
            render: (r) => (
              <div className="flex items-center gap-1 text-sm text-ink-900">
                <DoorOpen size={14} /> {r.hall_no || "—"}
              </div>
            ),
          },
          {
            key: "seat_no", header: "Seat No", className: "w-24 tabular-nums",
            render: (r) => <span className="font-mono text-ink-900">{r.seat_no || "—"}</span>,
          },
          {
            key: "countdown", header: "In", className: "w-32 tabular-nums",
            render: (r) => {
              const daysLeft = differenceInDays(parseISO(r.date), new Date());
              if (daysLeft < 0) return <span className="text-rose-600 font-medium">Completed</span>;
              if (daysLeft === 0) return <span className="text-amber-600 font-medium">Today</span>;
              return <span className="text-ink-900 font-medium">{daysLeft} days</span>;
            },
          },
        ] as DataTableColumn<ExamSchedule>[]}
      />
      {(!exams || exams.length === 0) && (
        <div className="text-center py-12 text-ink-500">
          <CalendarDays size={48} className="mx-auto mb-3 text-ink-300" />
          <p>No exams scheduled yet</p>
        </div>
      )}
    </div>
  );
}

function HallTicketTab({ institutionId }: { institutionId: number }) {
  const { data: cycles } = useQuery({
    queryKey: ["student-exam-cycles", institutionId],
    queryFn: () => api.get<ExamCycle[]>(`${ROOT(institutionId)}/exam-cycles`).then((r) => r.data).catch(() => []),
    enabled: !!institutionId,
  });
  const [selectedCycleId, setSelectedCycleId] = React.useState<number | null>(null);
  const { data: ticket } = useQuery({
    queryKey: ["student-hall-ticket", institutionId, selectedCycleId],
    queryFn: () => api.get<HallTicketStatus>(`${ROOT(institutionId)}/hall-ticket/${selectedCycleId}`).then((r) => r.data),
    enabled: !!institutionId && !!selectedCycleId,
  });
  const cycle = cycles?.find((c) => c.id === selectedCycleId);

  if (!cycles || cycles.length === 0) {
    return (
      <div className="text-center py-12 text-ink-500">
        <CalendarDays size={48} className="mx-auto mb-3 text-ink-300" />
        <p>No exam cycles found</p>
      </div>
    );
  }

  if (!selectedCycleId) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <SelectPrimitive.Root value={selectedCycleId === null ? "all" : String(selectedCycleId)} onValueChange={(v: string) => setSelectedCycleId(v === "all" ? null : Number(v))} className="w-80">
            <SelectPrimitive.Trigger className="flex h-10 w-full items-center justify-between rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none focus:ring-1 focus:ring-ink-900/10">
              <SelectPrimitive.Value placeholder="Select exam cycle" />
              <SelectPrimitive.Icon><CalendarDays size={16} /></SelectPrimitive.Icon>
            </SelectPrimitive.Trigger>
            <SelectPrimitive.Portal>
              <SelectPrimitive.Content className="relative z-50 min-w-[8rem] max-h-96 rounded-lg border border-ink-900/15 bg-white p-1 shadow-lg focus:outline-none">
                <SelectPrimitive.Viewport className="p-1">
                  {cycles?.map((c) => (
                    <SelectPrimitive.Item key={c.id} value={String(c.id)} className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">
                      <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                        <SelectPrimitive.ItemIndicator><CheckCircle size={12} /></SelectPrimitive.ItemIndicator>
                      </span>
                      <SelectPrimitive.ItemText>{c.name} ({c.academic_year})</SelectPrimitive.ItemText>
                    </SelectPrimitive.Item>
                  ))}
                </SelectPrimitive.Viewport>
              </SelectPrimitive.Content>
            </SelectPrimitive.Portal>
          </SelectPrimitive.Root>
        </div>
        <p className="text-sm text-ink-500">Select an exam cycle to view hall ticket eligibility</p>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="text-center py-12 text-ink-500">
        <RefreshCw size={48} className="mx-auto mb-3 text-ink-300 animate-spin" />
        <p>Loading hall ticket status...</p>
      </div>
    );
  }

  const isEligible = ticket.is_eligible;
  const ticketNum = ticket.ticket_number || `HT-${cycle?.name?.replace(/\s+/g, '-').toUpperCase()}-${institutionId}`;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-ink-900/10 bg-white p-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-semibold text-ink-900">{cycle?.name}</h3>
            <p className="text-sm text-ink-500">{cycle?.academic_year} • {format(parseISO(cycle?.starts_on || ""), "PP")} – {format(parseISO(cycle?.ends_on || ""), "PP")}</p>
          </div>
          <div className={`rounded-lg px-4 py-2 ${isEligible ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
            <div className="flex items-center gap-2 font-medium">
              {isEligible ? <ShieldCheck size={20} /> : <ShieldAlert size={20} />}
              {isEligible ? "ELIGIBLE" : "BLOCKED"}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 mb-4">
          <div className="rounded-lg border border-ink-900/10 bg-white p-4">
            <div className="flex items-center gap-2 mb-2">
              <BookOpen size={18} className={ticket.attendance_cleared ? "text-emerald-600" : "text-rose-600"} />
              <span className="font-medium text-ink-900">Attendance Eligibility</span>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className={`text-2xl font-bold tabular-nums ${ticket.attendance_cleared ? "text-emerald-600" : "text-rose-600"}`}>{ticket.attendance_pct.toFixed(1)}%</p>
                <p className="text-xs text-ink-500">Minimum required: 75%</p>
              </div>
              {ticket.has_condonation && (
                <StatusBadgeWrapper status="ON_DUTY" />
              )}
            </div>
            {!ticket.attendance_cleared && !ticket.has_condonation && (
              <p className="text-sm text-rose-600 mt-2">Below minimum threshold. <Button variant="ghost" size="sm" className="p-0 ml-1">Review Attendance</Button></p>
            )}
          </div>

          <div className="rounded-lg border border-ink-900/10 bg-white p-4">
            <div className="flex items-center gap-2 mb-2">
              <CreditCard size={18} className={ticket.finance_cleared ? "text-emerald-600" : "text-rose-600"} />
              <span className="font-medium text-ink-900">Finance Fee Clearance</span>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className={`text-2xl font-bold tabular-nums ${ticket.finance_cleared ? "text-emerald-600" : "text-rose-600"}`}>
                  {ticket.finance_cleared ? "Cleared" : `₹${ticket.finance_balance_due.toLocaleString()}`}
                </p>
                <p className="text-xs text-ink-500">Outstanding dues</p>
              </div>
            </div>
            {!ticket.finance_cleared && (
              <p className="text-sm text-rose-600 mt-2">Outstanding dues. <Button variant="ghost" size="sm" className="p-0 ml-1">Clear Fees</Button></p>
            )}
          </div>
        </div>

        {isEligible && ticket.qr_payload && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <h4 className="font-medium text-emerald-900 mb-3 flex items-center gap-2">
              <QrCode size={20} /> Your Hall Ticket
            </h4>
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1 min-w-0">
                <div className="rounded-lg border border-ink-900/10 bg-white p-4">
                  <p className="text-xs text-ink-500 mb-1">Ticket Number</p>
                  <p className="font-mono font-bold text-ink-900 tabular-nums">{ticketNum}</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 mt-3">
                  <div className="rounded-lg border border-ink-900/10 bg-white p-3">
                    <p className="text-xs text-ink-500">Exam Cycle</p>
                    <p className="font-medium text-ink-900 truncate">{cycle?.name}</p>
                  </div>
                  <div className="rounded-lg border border-ink-900/10 bg-white p-3">
                    <p className="text-xs text-ink-500">Dates</p>
                    <p className="font-medium text-ink-900">{format(parseISO(cycle?.starts_on || ""), "PP")} – {format(parseISO(cycle?.ends_on || ""), "PP")}</p>
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-center gap-2 shrink-0">
                <div className="rounded-lg border border-ink-900/10 bg-white p-4 min-w-[180px]">
                  <div className="aspect-square flex items-center justify-center bg-ink-100">
                    <QrCode size={120} className="text-ink-900" />
                    <p className="text-center text-xs text-ink-400 mt-2">QR Code</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => window.print()}><Print size={14} className="mr-1" /> Print</Button>
                  <Button variant="outline" size="sm"><Download size={14} className="mr-1" /> Download PDF</Button>
                </div>
              </div>
            </div>
            <div className="mt-3 p-3 rounded-lg border border-ink-900/10 bg-white text-xs text-ink-600">
              <strong className="text-ink-900">Instructions:</strong> Carry this hall ticket along with a valid photo ID to all exam sessions. The QR code will be scanned at the exam hall entrance. Mobile phones and electronic devices are strictly prohibited.
            </div>
          </div>
        )}

        {!isEligible && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-4">
            <h4 className="font-medium text-rose-900 mb-3 flex items-center gap-2">
              <ShieldAlert size={20} /> Hall Ticket Blocked
            </h4>
            <ul className="space-y-2">
              {ticket.block_reasons?.map((reason, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-rose-700">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
            <div className="flex gap-2 mt-4">
              {!ticket.attendance_cleared && (
                <Button variant="outline" size="sm" onClick={() => window.location.href = `/student/academics`}>
                  <BookOpen size={14} className="mr-1" /> Review Attendance
                </Button>
              )}
              {!ticket.finance_cleared && (
                <Button variant="outline" size="sm" onClick={() => window.location.href = `/student/fees`}>
                  <CreditCard size={14} className="mr-1" /> Clear Pending Fees
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ResultsTab({ institutionId }: { institutionId: number }) {
  const { data: results } = useQuery({
    queryKey: ["student-results", institutionId],
    queryFn: () => api.get<StudentResult[]>(`${ROOT(institutionId)}/results`).then((r) => r.data),
    enabled: !!institutionId,
  });
  const [selectedTerm, setSelectedTerm] = React.useState<string | null>(null);
  const [openReportCard, setOpenReportCard] = React.useState<StudentResult | null>(null);

  const terms = results?.map((r) => r.term_label) ?? [];
  if (!selectedTerm && terms.length > 0) setSelectedTerm(terms[0]);
  const currentResult = results?.find((r) => r.term_label === selectedTerm);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">Published Results</h3>
        <SelectPrimitive.Root value={selectedTerm || "all"} onValueChange={(v: string) => setSelectedTerm(v === "all" ? null : v)} className="w-64">
          <SelectPrimitive.Trigger className="flex h-10 w-full items-center justify-between rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none focus:ring-1 focus:ring-ink-900/10">
            <SelectPrimitive.Value placeholder="Select term" />
            <SelectPrimitive.Icon><CalendarDays size={16} /></SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>
          <SelectPrimitive.Portal>
            <SelectPrimitive.Content className="relative z-50 min-w-[8rem] max-h-96 rounded-lg border border-ink-900/15 bg-white p-1 shadow-lg focus:outline-none">
              <SelectPrimitive.Viewport className="p-1">
                {terms.map((t) => (
                  <SelectPrimitive.Item key={t} value={t} className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">
                    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                      <SelectPrimitive.ItemIndicator><CheckCircle size={12} /></SelectPrimitive.ItemIndicator>
                    </span>
                    <SelectPrimitive.ItemText>{t}</SelectPrimitive.ItemText>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
      </div>

      {currentResult && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-ink-900/10 bg-white p-4">
              <p className="text-xs text-ink-500">Term SGPA</p>
              <p className="text-2xl font-bold tabular-nums text-ink-900">{currentResult.sgpa.toFixed(2)}</p>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-white p-4">
              <p className="text-xs text-ink-500">Cumulative CGPA</p>
              <p className="text-2xl font-bold tabular-nums text-ink-900">{currentResult.cgpa.toFixed(2)}</p>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-white p-4">
              <p className="text-xs text-ink-500">Credits Earned</p>
              <p className="text-2xl font-bold tabular-nums text-ink-900">
                {currentResult.subjects.reduce((a, s) => a + (s.credits || 0), 0)}
              </p>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-white p-4">
              <p className="text-xs text-ink-500">Status</p>
              <StatusBadgeWrapper status={currentResult.result_status} />
            </div>
          </div>

          <DataTable<typeof currentResult.subjects[0]>
            rows={currentResult.subjects}
            rowKey={(r) => r.course_code}
            emptyTitle="No subjects"
            columns={[
              { key: "course_code", header: "Course Code", className: "w-36" },
              { key: "course_name", header: "Course Name", className: "min-w-[200px]" },
              { key: "internal", header: "Internal", className: "w-24 tabular-nums text-center" },
              { key: "external", header: "External", className: "w-24 tabular-nums text-center" },
              { key: "total", header: "Total", className: "w-24 tabular-nums text-center font-medium" },
              { key: "grade", header: "Grade", className: "w-20", render: (r) => <StatusBadgeWrapper status={r.grade} /> },
              { key: "grade_points", header: "Grade Pts", className: "w-24 tabular-nums text-center" },
              { key: "credits", header: "Credits", className: "w-20 tabular-nums text-center" },
            ] as DataTableColumn<any>[]}
          />

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenReportCard(currentResult)}>
              <Print size={14} className="mr-1" /> Print / Download Report Card
            </Button>
          </div>
        </div>
      )}

      {!currentResult && results && results.length > 0 && (
        <div className="text-center py-8 text-ink-500">
          <FileText size={48} className="mx-auto mb-3 text-ink-300" />
          <p>Select a term to view results</p>
        </div>
      )}

      {(!results || results.length === 0) && (
        <div className="text-center py-12 text-ink-500">
          <FileText size={48} className="mx-auto mb-3 text-ink-300" />
          <p>No results published yet</p>
        </div>
      )}
    </div>
  );

  // Report Card Modal
  const reportCardModal = (
    <DetailDrawer
      open={!!openReportCard}
      title="Report Card"
      onClose={() => setOpenReportCard(null)}
    >
      <div className="space-y-4">
        <div className="text-center mb-4">
          <h3 className="text-lg font-bold text-ink-900">Campus OS - Report Card</h3>
          <p className="text-sm text-ink-500">{openReportCard?.term_label}</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div><span className="text-xs text-ink-500">Term SGPA</span><br/><span className="font-bold text-ink-900">{openReportCard?.sgpa.toFixed(2)}</span></div>
          <div><span className="text-xs text-ink-500">CGPA</span><br/><span className="font-bold text-ink-900">{openReportCard?.cgpa.toFixed(2)}</span></div>
        </div>
        <DataTable<typeof openReportCard.subjects[0]>
          rows={openReportCard?.subjects ?? []}
          rowKey={(r) => r.course_code}
          columns={[
            { key: "course_code", header: "Code" },
            { key: "course_name", header: "Course" },
            { key: "internal", header: "Int.", className: "tabular-nums text-center" },
            { key: "external", header: "Ext.", className: "tabular-nums text-center" },
            { key: "total", header: "Total", className: "tabular-nums text-center font-medium" },
            { key: "grade", header: "Grade", render: (r) => <StatusBadgeWrapper status={r.grade} /> },
            { key: "grade_points", header: "GP", className: "tabular-nums text-center" },
            { key: "credits", header: "Cr.", className: "tabular-nums text-center" },
          ] as DataTableColumn<any>[]}
        />
        <div className="flex justify-end gap-2 pt-2 border-t border-ink-900/10">
          <Button variant="outline" onClick={() => window.print()}><Print size={14} className="mr-1" /> Print</Button>
          <Button variant="outline" onClick={() => setOpenReportCard(null)}>Close</Button>
        </div>
      </div>
    </DetailDrawer>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">Published Results</h3>
        <SelectPrimitive.Root value={selectedTerm || "all"} onValueChange={(v: string) => setSelectedTerm(v === "all" ? null : v)} className="w-64">
          <SelectPrimitive.Trigger className="flex h-10 w-full items-center justify-between rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none focus:ring-1 focus:ring-ink-900/10">
            <SelectPrimitive.Value placeholder="Select term" />
            <SelectPrimitive.Icon><CalendarDays size={16} /></SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>
          <SelectPrimitive.Portal>
            <SelectPrimitive.Content className="relative z-50 min-w-[8rem] max-h-96 rounded-lg border border-ink-900/15 bg-white p-1 shadow-lg focus:outline-none">
              <SelectPrimitive.Viewport className="p-1">
                {terms.map((t) => (
                  <SelectPrimitive.Item key={t} value={t} className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">
                    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                      <SelectPrimitive.ItemIndicator><CheckCircle size={12} /></SelectPrimitive.ItemIndicator>
                    </span>
                    <SelectPrimitive.ItemText>{t}</SelectPrimitive.ItemText>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
      </div>

      {currentResult && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-ink-900/10 bg-white p-4">
              <p className="text-xs text-ink-500">Term SGPA</p>
              <p className="text-2xl font-bold tabular-nums text-ink-900">{currentResult.sgpa.toFixed(2)}</p>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-white p-4">
              <p className="text-xs text-ink-500">Cumulative CGPA</p>
              <p className="text-2xl font-bold tabular-nums text-ink-900">{currentResult.cgpa.toFixed(2)}</p>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-white p-4">
              <p className="text-xs text-ink-500">Credits Earned</p>
              <p className="text-2xl font-bold tabular-nums text-ink-900">
                {currentResult.subjects.reduce((a, s) => a + (s.credits || 0), 0)}
              </p>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-white p-4">
              <p className="text-xs text-ink-500">Status</p>
              <StatusBadgeWrapper status={currentResult.result_status} />
            </div>
          </div>

          <DataTable<typeof currentResult.subjects[0]>
            rows={currentResult.subjects}
            rowKey={(r) => r.course_code}
            emptyTitle="No subjects"
            columns={[
              { key: "course_code", header: "Course Code", className: "w-36" },
              { key: "course_name", header: "Course Name", className: "min-w-[200px]" },
              { key: "internal", header: "Internal", className: "w-24 tabular-nums text-center" },
              { key: "external", header: "External", className: "w-24 tabular-nums text-center" },
              { key: "total", header: "Total", className: "w-24 tabular-nums text-center font-medium" },
              { key: "grade", header: "Grade", className: "w-20", render: (r) => <StatusBadgeWrapper status={r.grade} /> },
              { key: "grade_points", header: "Grade Pts", className: "w-24 tabular-nums text-center" },
              { key: "credits", header: "Credits", className: "w-20 tabular-nums text-center" },
            ] as DataTableColumn<any>[]}
          />

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenReportCard(currentResult)}>
              <Print size={14} className="mr-1" /> Print / Download Report Card
            </Button>
          </div>
        </div>
      )}

      {!currentResult && results && results.length > 0 && (
        <div className="text-center py-8 text-ink-500">
          <FileText size={48} className="mx-auto mb-3 text-ink-300" />
          <p>Select a term to view results</p>
        </div>
      )}

      {(!results || results.length === 0) && (
        <div className="text-center py-12 text-ink-500">
          <FileText size={48} className="mx-auto mb-3 text-ink-300" />
          <p>No results published yet</p>
        </div>
      )}
    </div>
  );
  {reportCardModal}
}

function ReevaluationTab({ institutionId }: { institutionId: number }) {
  const queryClient = useQueryClient();
  const { data: results } = useQuery({
    queryKey: ["student-results", institutionId],
    queryFn: () => api.get<StudentResult[]>(`${ROOT(institutionId)}/results`).then((r) => r.data),
    enabled: !!institutionId,
  });
  const { data: reevaluations } = useQuery({
    queryKey: ["student-reevaluations", institutionId],
    queryFn: () => api.get<ReevaluationRequest[]>(`${ROOT(institutionId)}/reevaluations`).then((r) => r.data).catch(() => []),
    enabled: !!institutionId,
  });
  const [openModal, setOpenModal] = React.useState(false);
  const [form, setForm] = React.useState({ result_id: "", course_id: "", reason: "" });

  const publishedSubjects = results?.flatMap((r) => 
    r.subjects.map((s) => ({ ...s, result_id: r.id, term_label: r.term_label }))
  ) ?? [];

  const createMutation = useMutation({
    mutationFn: (data: typeof form) => api.post(`${ROOT(institutionId)}/reevaluations`, data),
    onSuccess: () => {
      setOpenModal(false);
      setForm({ result_id: "", course_id: "", reason: "" });
      queryClient.invalidateQueries({ queryKey: ["student-reevaluations", institutionId] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(form);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink-900">Re-evaluation Requests</h3>
        <Button onClick={() => setOpenModal(true)} disabled={publishedSubjects.length === 0}>
          <FileText size={16} className="mr-2" /> Request Re-evaluation
        </Button>
      </div>

      {openModal && (
        <DetailDrawer open={true} title="Request Re-evaluation" onClose={() => setOpenModal(false)}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1">Subject</label>
              <SelectPrimitive.Root value={form.course_id} onValueChange={(v: string) => setForm({ ...form, course_id: v, result_id: publishedSubjects.find(s => s.course_id === v)?.result_id || "" })} className="w-full">
                <SelectPrimitive.Trigger className="flex h-10 w-full items-center justify-between rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none focus:ring-1 focus:ring-ink-900/10">
                  <SelectPrimitive.Value placeholder="Select subject" />
                  <SelectPrimitive.Icon><CalendarDays size={16} /></SelectPrimitive.Icon>
                </SelectPrimitive.Trigger>
                <SelectPrimitive.Portal>
                  <SelectPrimitive.Content className="relative z-50 min-w-[8rem] max-h-96 rounded-lg border border-ink-900/15 bg-white p-1 shadow-lg focus:outline-none">
                    <SelectPrimitive.Viewport className="p-1">
                      {publishedSubjects.map((s) => (
                        <SelectPrimitive.Item key={s.course_id} value={s.course_id} className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">
                          <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                            <SelectPrimitive.ItemIndicator><CheckCircle size={12} /></SelectPrimitive.ItemIndicator>
                          </span>
                          <SelectPrimitive.ItemText>{s.course_code} - {s.course_name} ({s.term_label})</SelectPrimitive.ItemText>
                        </SelectPrimitive.Item>
                      ))}
                    </SelectPrimitive.Viewport>
                  </SelectPrimitive.Content>
                </SelectPrimitive.Portal>
              </SelectPrimitive.Root>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1">Reason</label>
              <Textarea value={form.reason} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setForm({ ...form, reason: e.target.value })} rows={4} required placeholder="Explain why you are requesting re-evaluation..." />
            </div>
            <p className="text-xs text-ink-500">Note: A re-evaluation fee may apply as per institution policy. The fee will be added to your account if the request is approved.</p>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpenModal(false)}>Cancel</Button>
              <Button type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? "Submitting..." : "Submit Request"}</Button>
            </div>
          </form>
        </DetailDrawer>
      )}

      <DataTable<ReevaluationRequest>
        rows={reevaluations ?? []}
        rowKey={(r) => r.id}
        loading={!reevaluations}
        emptyTitle="No re-evaluation requests"
        emptyDescription="Your re-evaluation requests will appear here."
        columns={[
          { key: "course_code", header: "Course", className: "w-36" },
          { key: "course_name", header: "Course Name", className: "min-w-[200px]" },
          { key: "status", header: "Status", render: (r) => <StatusBadgeWrapper status={r.status} /> },
          { key: "requested_at", header: "Requested", render: (r) => format(parseISO(r.requested_at), "PP") },
          { key: "reviewed_at", header: "Reviewed", render: (r) => r.reviewed_at ? format(parseISO(r.reviewed_at), "PP") : "—" },
          { key: "updated_marks", header: "Updated Marks", className: "w-32 tabular-nums text-center", render: (r) => r.updated_marks !== undefined ? <span className="font-medium text-emerald-600">{r.updated_marks}</span> : <span className="text-ink-400">—</span> },
          { key: "review_remark", header: "Remark", render: (r) => r.review_remark || "—" },
        ] as DataTableColumn<ReevaluationRequest>[]}
      />
      {(!reevaluations || reevaluations.length === 0) && (
        <div className="text-center py-12 text-ink-500">
          <FileText size={48} className="mx-auto mb-3 text-ink-300" />
          <p>No re-evaluation requests yet</p>
        </div>
      )}
    </div>
  );
}

export function StudentExams() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  const institutionId = ws?.institutionId;

  if (loading || !institutionId) return <WorkspaceFrame role={role} ws={ws} loading={loading} title="Exams & Results" subtitle="Loading..." />;

  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      title="Exams & Results"
      subtitle="Exam schedule, hall ticket, published results and re-evaluation requests."
    >
      <TabsPrimitive.Root defaultValue="schedule" className="w-full">
        <TabsPrimitive.List className="grid w-full grid-cols-4">
          <TabsPrimitive.Trigger value="schedule"><CalendarDays size={16} className="mr-2" /> Schedule</TabsPrimitive.Trigger>
          <TabsPrimitive.Trigger value="hallticket"><CreditCard size={16} className="mr-2" /> Hall Ticket</TabsPrimitive.Trigger>
          <TabsPrimitive.Trigger value="results"><FileText size={16} className="mr-2" /> Results</TabsPrimitive.Trigger>
          <TabsPrimitive.Trigger value="reeval"><FileText size={16} className="mr-2" /> Re-evaluation</TabsPrimitive.Trigger>
        </TabsPrimitive.List>
        <TabsPrimitive.Content value="schedule" className="mt-4">
          <ExamScheduleTab institutionId={institutionId} />
        </TabsPrimitive.Content>
        <TabsPrimitive.Content value="hallticket" className="mt-4">
          <HallTicketTab institutionId={institutionId} />
        </TabsPrimitive.Content>
        <TabsPrimitive.Content value="results" className="mt-4">
          <ResultsTab institutionId={institutionId} />
        </TabsPrimitive.Content>
        <TabsPrimitive.Content value="reeval" className="mt-4">
          <ReevaluationTab institutionId={institutionId} />
        </TabsPrimitive.Content>
      </TabsPrimitive.Root>
    </WorkspaceFrame>
  );
}