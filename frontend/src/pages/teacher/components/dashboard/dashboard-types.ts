/** Teacher dashboard — shared payload types for the 3-band canvas. */
import type { TodayAction as StudentTodayAction, TodayScheduleItem as StudentTodayScheduleItem, TodayNotice as StudentTodayNotice, TodayPayload as StudentTodayPayload } from "@/pages/student/components/dashboard/dashboard-types";

/** Teacher-specific today payload — extends the base TodayPayload with teacher-specific fields. */
export interface TeacherTodayPayload extends Omit<StudentTodayPayload, 'actions' | 'schedule' | 'notices'> {
  /** Teacher's assigned classes for today */
  schedule: TodayScheduleItem[];
  /** Unread announcements for the teacher */
  notices: TodayNotice[];
  /** Action items for the teacher */
  actions: TodayAction[];
}

/** A class/event on the teacher's schedule today. */
export interface TodayScheduleItem extends StudentTodayScheduleItem {
  batch_name: string;
  course_name: string;
}

/** A notice/announcement for the teacher. */
export interface TodayNotice extends StudentTodayNotice {
}

/** An assignable action item. */
export interface TodayAction extends StudentTodayAction {
}

/** Teacher attendance summary row. */
export interface TeacherAttendanceRow {
  batch_name: string;
  course_name: string;
  present: number;
  total: number;
  percent: number;
}

/** Teacher progress/performance snapshot. */
export interface TeacherProgressSnapshot {
  classes_taught: number;
  assignments_graded: number;
  pending_grading: number;
  average_score: number;
}

/** Teacher KPI item. */
export interface TeacherKpiItem {
  key: string;
  label: string;
  value: string | number;
  detail?: string;
  tone: "orange" | "green" | "blue" | "amber" | "purple";
}

/** Attendance bars chart data. */
export interface AttendanceBarItem {
  label: string;
  present: number;
  total: number;
  percent: number;
}

/** Term trend data point. */
export interface TrendPoint {
  term: string;
  average: number;
  graded: number;
  total: number;
}