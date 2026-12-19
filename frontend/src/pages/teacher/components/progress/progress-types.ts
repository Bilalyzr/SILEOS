/** Teacher Progress — payload types (mirror backend campus_teacher_roster analytics + interventions). */

export type InterventionStatus = "open" | "in_progress" | "resolved";

export interface AtRiskStudent {
  member_id: number;
  name: string;
  roll_number: string;
  batch_name: string;
  attendance_pct: number | null;
  latest_score: number | null;
  average: number | null;
  at_risk: boolean;
  risk_reasons: string[];
  has_open_intervention: boolean;
}

export interface ProgressAnalytics {
  student_count: number;
  scored_count: number;
  distribution: { label: string; count: number }[];
  pass_fail?: { pass: number; fail: number; threshold: number };
  batch_trend: { label: string; attendance: number | null; performance: number | null }[];
  term_trend: { label: string; average: number }[];
  at_risk: AtRiskStudent[];
}

export interface Intervention {
  id: number;
  student_member_id: number;
  student_name: string;
  trigger_reason: string;
  notes: string;
  action_plan: string;
  follow_up_on: string | null;
  status: InterventionStatus;
  created_at: string;
}

export interface InterventionBody {
  student_member_id: number;
  trigger_reason: string;
  notes: string;
  action_plan: string;
  follow_up_on: string | null;
}

export const STATUS_LABELS: Record<InterventionStatus, string> = { open: "Open", in_progress: "In progress", resolved: "Resolved" };
