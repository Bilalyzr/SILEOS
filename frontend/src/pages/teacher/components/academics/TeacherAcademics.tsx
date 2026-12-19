/** /teacher/academics — 4-tab operational workspace: Timetable, Attendance, Lecture Logs, OD Approvals. */
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/api/axios";
import { toast } from "react-hot-toast";
import { WorkspaceFrame, useWorkspace } from "@/pages/campus/workspace-helpers";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { usePermission } from "@/auth/rbac/usePermission";
import type {
  TimetableSlot,
  ClassAttendanceSession,
  AttendanceEntry,
  LectureSessionLog,
  StudentLeaveRequest,
  AssignedCourse,
  SyllabusUnit,
} from "./academics-types";
import {
  todayISO,
  currentOrNextClass,
} from "./academics-helpers";
import { TimetableTab } from "./TimetableTab";
import { AttendanceTab } from "./AttendanceTab";
import { LectureLogsTab } from "./LectureLogsTab";
import { ODApprovalsTab } from "./ODApprovalsTab";

const root = (iid: number) => `/institutions/${iid}`;

export function TeacherAcademics() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const iid = ws?.institutionId;
  const qc = useQueryClient();

  // Tab state
  const [tab, setTab] = useState<"timetable" | "attendance" | "lecture-logs" | "od-approvals">("timetable");

  // Timetable data
  const timetable = useQuery({
    queryKey: ["teacher-timetable", iid],
    queryFn: async () => (await api.get<TimetableSlot[]>(`${root(iid!)}/teacher/timetable`)).data,
    enabled: !!iid,
  });

  // Today's selected slot for attendance
  const [selectedSlot, setSelectedSlot] = useState<TimetableSlot | null>(null);
  const [attendanceDate, setAttendanceDate] = useState(todayISO());

  // Attendance session data
  const attendanceSession = useQuery({
    queryKey: ["teacher-attendance-session", iid, selectedSlot?.id, attendanceDate],
    queryFn: async () => {
      if (!selectedSlot) return null;
      return (await api.get<ClassAttendanceSession>(`${root(iid!)}/teacher/attendance/session`, {
        params: { slot_id: selectedSlot.id, date: attendanceDate },
      })).data;
    },
    enabled: !!iid && !!selectedSlot,
  });

  // Student roster for selected slot
  const studentRoster = useQuery({
    queryKey: ["teacher-student-roster", iid, selectedSlot?.batch_id, attendanceDate],
    queryFn: async () => {
      if (!selectedSlot) return [];
      return (await api.get<{ student_id: number; student_name: string; pre_tagged_od: boolean }[]>(
        `${root(iid!)}/teacher/students/batch/${selectedSlot.batch_id}`, { params: { date: attendanceDate } }
      )).data;
    },
    enabled: !!iid && !!selectedSlot,
  });

  // Lecture logs
  const lectureLogs = useQuery({
    queryKey: ["teacher-lecture-logs", iid],
    queryFn: async () => (await api.get<LectureSessionLog[]>(`${root(iid!)}/teacher/lecture-logs`)).data,
    enabled: !!iid,
  });

  // Syllabus units for modal
  const syllabusUnits = useQuery({
    queryKey: ["teacher-syllabus-units", iid],
    queryFn: async () => (await api.get<SyllabusUnit[]>(`${root(iid!)}/teacher/syllabus-units`)).data,
    enabled: !!iid,
  });

  // Assigned courses for modal
  const assignedCourses = useQuery({
    queryKey: ["teacher-courses", iid],
    queryFn: async () => (await api.get<AssignedCourse[]>(`${root(iid!)}/teacher/courses`)).data,
    enabled: !!iid,
  });

  // OD/Leave requests
  const odRequests = useQuery({
    queryKey: ["teacher-od-requests", iid],
    queryFn: async () => (await api.get<StudentLeaveRequest[]>(`${root(iid!)}/teacher/od-requests`)).data,
    enabled: !!iid,
  });

  // Mutations
  const submitAttendance = useMutation<unknown, Error, { session_id: number; entries: AttendanceEntry[] }>({
    mutationFn: async (data: { session_id: number; entries: AttendanceEntry[] }) =>
      (await api.post(`${root(iid!)}/teacher/attendance/submit`, data)).data,
    onSuccess: () => {
      toast.success("Attendance submitted");
      qc.invalidateQueries({ queryKey: ["teacher-attendance-session", iid, selectedSlot?.id, attendanceDate] });
      qc.invalidateQueries({ queryKey: ["teacher-timetable", iid] });
    },
    onError: (e) => toast.error((e as any)?.response?.data?.detail ?? "Failed to submit attendance"),
  });

  const logLecture = useMutation<unknown, Error, { course_id: number; batch_id: number; date: string; unit_id: number | null; topic_covered: string; delivery_mode: "LECTURE" | "LAB" | "TUTORIAL"; notes: string; mark_unit_completed: boolean }>({
    mutationFn: async (data) => (await api.post(`${root(iid!)}/teacher/lecture-logs`, data)).data,
    onSuccess: () => {
      toast.success("Lecture logged");
      qc.invalidateQueries({ queryKey: ["teacher-lecture-logs", iid] });
      qc.invalidateQueries({ queryKey: ["teacher-syllabus-units", iid] });
    },
    onError: (e) => toast.error((e as any)?.response?.data?.detail ?? "Failed to log lecture"),
  });

  const approveOD = useMutation<unknown, Error, { id: number; action: "approve" | "reject"; remark?: string }>({
    mutationFn: async (data) => (await api.post(`${root(iid!)}/teacher/od-requests/${data.id}/${data.action}`, { remark: data.remark })).data,
    onSuccess: () => {
      toast.success("Request updated");
      qc.invalidateQueries({ queryKey: ["teacher-od-requests", iid] });
    },
    onError: (e) => toast.error((e as any)?.response?.data?.detail ?? "Failed to update request"),
  });

  // UI state
  const [logLectureOpen, setLogLectureOpen] = useState(false);
  const [odDrawer, setOdDrawer] = useState<StudentLeaveRequest | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [logLectureForm, setLogLectureForm] = useState({
    course_id: "",
    batch_id: "",
    date: todayISO(),
    unit_id: "",
    topic_covered: "",
    delivery_mode: "LECTURE" as "LECTURE" | "LAB" | "TUTORIAL",
    notes: "",
    mark_unit_completed: false,
  });
  const [odRemark, setOdRemark] = useState("");

  // A class belongs to one date: choosing it sets the register date; opening it from the timetable goes to the register.
  const pickSlot = (slot: TimetableSlot) => {
    setSelectedSlot(slot);
    if (slot.date) setAttendanceDate(slot.date);
  };
  const openRegister = (slot: TimetableSlot) => {
    pickSlot(slot);
    setTab("attendance");
  };

  // Auto-select today's current/next class when timetable loads
  useEffect(() => {
    if (timetable.data && !selectedSlot) {
      const current = currentOrNextClass(timetable.data);
      if (current) pickSlot(current);
    }
  }, [timetable.data, selectedSlot]);

  if (loading || !ws) return <CampusOsLoading label="Loading academics…" />;

  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      permission="academics.attendance.mark"
      title="Academics"
      subtitle="Today's timetable, class attendance for your batches and the lecture log."
    >
      <Tabs value={tab} onValueChange={(v: string) => setTab(v as "timetable" | "attendance" | "lecture-logs" | "od-approvals")} className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="timetable">Weekly Timetable</TabsTrigger>
          <TabsTrigger value="attendance">Class Attendance</TabsTrigger>
          <TabsTrigger value="lecture-logs">Lecture Logs</TabsTrigger>
          <TabsTrigger value="od-approvals">OD Approvals</TabsTrigger>
        </TabsList>

        {/* TAB 1: Weekly Timetable */}
        <TabsContent value="timetable" className="space-y-4">
          <TimetableTab
            timetable={timetable}
            selectedSlot={selectedSlot}
            onSelectSlot={openRegister}
          />
        </TabsContent>

        {/* TAB 2: Class Attendance */}
        <TabsContent value="attendance" className="space-y-4">
          <AttendanceTab
            timetable={timetable}
            selectedSlot={selectedSlot}
            onSelectSlot={pickSlot}
            attendanceDate={attendanceDate}
            setAttendanceDate={setAttendanceDate}
            attendanceSession={attendanceSession}
            studentRoster={studentRoster}
            submitAttendance={submitAttendance}
            confirmSubmit={confirmSubmit}
            setConfirmSubmit={setConfirmSubmit}
          />
        </TabsContent>

        {/* TAB 3: Lecture Logs */}
        <TabsContent value="lecture-logs" className="space-y-4">
          <LectureLogsTab
            iid={iid!}
            lectureLogs={lectureLogs}
            syllabusUnits={syllabusUnits}
            assignedCourses={assignedCourses}
            logLecture={logLecture}
            logLectureOpen={logLectureOpen}
            setLogLectureOpen={setLogLectureOpen}
            logLectureForm={logLectureForm}
            setLogLectureForm={setLogLectureForm}
          />
        </TabsContent>

        {/* TAB 4: OD Approvals */}
        <TabsContent value="od-approvals" className="space-y-4">
          <ODApprovalsTab
            iid={iid!}
            odRequests={odRequests}
            odDrawer={odDrawer}
            setOdDrawer={setOdDrawer}
            approveOD={approveOD}
            odRemark={odRemark}
            setOdRemark={setOdRemark}
          />
        </TabsContent>
      </Tabs>
    </WorkspaceFrame>
  );
}