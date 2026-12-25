/** What SILEOS set up for a campus. Mirrors backend services/campus_profile.py. */
export interface CampusProfileSummary {
  name: string; logoUrl: string; type: string; accentColor: string; academicYear: string; timezone: string; minAttendancePct: number | null;
  currency: string; dateFormat: string; workingDays: string[]; termStructure: string;
  gradingScale: { grade: string; minPct: number; maxPct: number }[];
  customAttributes: { key: string; label: string; value: string | number | boolean }[];
}
