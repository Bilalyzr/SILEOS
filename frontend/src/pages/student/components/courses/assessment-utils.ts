/** Pure helpers for the assessment desk. Assessments carry a due date and the student's own score; there is no submission step. */
import { differenceInCalendarDays, isValid, parseISO } from "date-fns";
import type { AcademicsAssessment } from "../academics/campus-api";

export type AssessmentStatus = "graded" | "overdue" | "due" | "open";

export interface AssessmentView {
  id: number;
  title: string;
  maxScore: number;
  score: number | null;
  feedback: string | null;
  dueOn: string | null;
  status: AssessmentStatus;
  /** Calendar days until due (negative once overdue); null without a due date. */
  daysLeft: number | null;
}

export function toView(a: AcademicsAssessment, now: Date): AssessmentView {
  const own = Array.isArray(a.scores) ? a.scores[0] : undefined;
  const score = typeof own?.score === "number" && Number.isFinite(own.score) ? own.score : null;
  const due = a.due_on ? parseISO(a.due_on) : null;
  const daysLeft = due && isValid(due) ? differenceInCalendarDays(due, now) : null;
  const status: AssessmentStatus = score !== null ? "graded" : daysLeft === null ? "open" : daysLeft < 0 ? "overdue" : "due";
  return { id: a.id, title: a.title, maxScore: Number.isFinite(a.max_score) ? a.max_score : 0, score, feedback: own?.feedback ?? null, dueOn: a.due_on, status, daysLeft };
}

export function countdown(v: AssessmentView): string {
  if (v.daysLeft === null) return "No due date";
  if (v.daysLeft < 0) return `${-v.daysLeft} day${v.daysLeft === -1 ? "" : "s"} overdue`;
  if (v.daysLeft === 0) return "Due today";
  return `Due in ${v.daysLeft} day${v.daysLeft === 1 ? "" : "s"}`;
}
