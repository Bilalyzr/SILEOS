/** Response of GET /institutions/:id/student/progress (real, currently empty until a mentor snapshot exists). */
export interface MentorNote { date?: string; mentor?: string; feedback?: string; type?: string }
export interface ProgressData {
  mentor_feedback: MentorNote[];
  at_risk_flag: boolean;
  intervention_plan?: string | null;
}

export function normalizeProgress(raw: unknown): ProgressData {
  const r = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Partial<ProgressData>;
  return {
    mentor_feedback: Array.isArray(r.mentor_feedback) ? r.mentor_feedback : [],
    at_risk_flag: r.at_risk_flag === true,
    intervention_plan: typeof r.intervention_plan === "string" && r.intervention_plan ? r.intervention_plan : null,
  };
}
