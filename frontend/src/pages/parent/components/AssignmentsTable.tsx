/** Read-only list of assignments, filterable by where each one stands. */
import { DataTable } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { ChildAssignment } from "@/types/parent";
import { day } from "./parts";

export type AssignmentState = "Overdue" | "Pending" | "Submitted" | "Graded";

export function assignmentState(a: ChildAssignment, now = Date.now()): AssignmentState {
  const sent = a.submission && a.submission.status !== "ASSIGNED" && !a.submission.needs_revision;
  if (a.submission?.status === "GRADED" && !a.submission.needs_revision) return "Graded";
  if (sent) return "Submitted";
  return new Date(a.due_at).getTime() < now ? "Overdue" : "Pending";
}

const TONE: Record<AssignmentState, string> = { Overdue: "overdue", Pending: "pending", Submitted: "done", Graded: "done" };
const STATES: AssignmentState[] = ["Overdue", "Pending", "Submitted", "Graded"];

export function AssignmentsTable({ rows }: { rows: ChildAssignment[] }) {
  return (
    <DataTable
      rows={rows}
      rowKey={(a) => a.id}
      searchKeys={["title"]}
      emptyTitle="No assignments"
      filters={[{ key: "state", label: "Status", options: STATES.map((s) => ({ label: s, value: s })), predicate: (a, v) => assignmentState(a) === v }]}
      columns={[
        { key: "title", header: "Assignment" },
        { key: "due_at", header: "Due date", render: (a) => day(a.due_at) },
        { key: "state", header: "Status", render: (a) => <StatusBadge status={TONE[assignmentState(a)]} label={assignmentState(a)} /> },
        { key: "marks", header: "Marks", className: "tabular-nums", render: (a) => (a.submission?.marks_obtained == null ? "—" : `${a.submission.marks_obtained} / ${a.max_marks}`) },
        { key: "feedback", header: "Teacher feedback", render: (a) => a.submission?.faculty_feedback || "—" },
      ]}
    />
  );
}
