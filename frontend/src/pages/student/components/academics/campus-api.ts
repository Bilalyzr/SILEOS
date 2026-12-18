/** Hooks for the older, populated campus modules students can read: overview batches, pilot events and /academics. */
import { useQueries, useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { institutionApi } from "@/api/institutions";

export interface PilotEvent {
  id: number;
  title: string;
  kind: string;
  starts_at: string;
  ends_at: string;
  batch_id: number | null;
  batch_name: string | null;
  teacher_member_id: number | null;
  substitute_member_id: number | null;
  substitute_name: string | null;
  location: string | null;
  description: string | null;
}

export interface AcademicsAssessment {
  id: number;
  title: string;
  term_id: number | null;
  max_score: number;
  due_on: string | null;
  scores: { member_id: number; score: number | null; feedback: string | null }[];
}

export interface AcademicsPayload {
  students: { id: number; name: string }[];
  attendance: { member_id: number; status: string; day: string }[];
  assessments: AcademicsAssessment[];
}

export interface BatchRef {
  id: number;
  name: string;
}

/** The student's own batches (the overview already scopes them to the caller). */
export function useMyBatches(iid: number) {
  const query = useQuery({
    queryKey: ["institution-overview", iid],
    queryFn: () => institutionApi.overview(iid),
  });
  const batches: BatchRef[] = Array.isArray(query.data?.batches)
    ? query.data.batches.map((b) => ({ id: b.id, name: b.name }))
    : [];
  return { query, batches };
}

export function usePilotEvents(iid: number, range?: { from: Date; to: Date }) {
  const from = range?.from.toISOString();
  const to = range?.to.toISOString();
  return useQuery({
    queryKey: ["student-pilot-events", iid, from ?? "default", to ?? "default"],
    queryFn: () =>
      api
        .get<PilotEvent[]>(`/institutions/${iid}/pilot/events`, { params: from && to ? { starts_after: from, starts_before: to } : undefined })
        .then((r) => (Array.isArray(r.data) ? r.data : [])),
  });
}

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** GET /academics for one batch and day; without a day the server answers for today and still lists assessments. */
export const fetchAcademics = (iid: number, batchId: number, day?: string) =>
  api.get<AcademicsPayload>(`/institutions/${iid}/academics`, { params: { batch_id: batchId, day } }).then((r) => r.data);

export function useAssessments(iid: number, batchId: number | undefined) {
  return useQuery({
    queryKey: ["student-academics", iid, batchId, "assessments"],
    enabled: batchId !== undefined,
    queryFn: () => fetchAcademics(iid, batchId as number),
    select: (d) => (Array.isArray(d?.assessments) ? d.assessments : []),
  });
}

export interface DayRecord {
  day: string;
  status: string;
}

/** The register is stored per day, so the log is assembled from one self-scoped call per recent day. */
export function useAttendanceDays(iid: number, batchId: number | undefined, days = 21) {
  const list = Array.from({ length: days }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return isoDay(d);
  });
  const results = useQueries({
    queries: list.map((day) => ({
      queryKey: ["student-academics", iid, batchId, "day", day],
      enabled: batchId !== undefined,
      staleTime: 5 * 60_000,
      queryFn: () => fetchAcademics(iid, batchId as number, day),
    })),
  });
  const records: DayRecord[] = results.flatMap((r) =>
    Array.isArray(r.data?.attendance) ? r.data.attendance.map((a) => ({ day: a.day, status: a.status })) : [],
  );
  const failed = results.find((r) => r.isError);
  return {
    records: records.sort((a, b) => b.day.localeCompare(a.day)),
    days,
    isLoading: batchId !== undefined && results.some((r) => r.isLoading),
    isError: !!failed,
    error: failed?.error,
    refetch: () => results.forEach((r) => { if (r.isError) void r.refetch(); }),
  };
}
