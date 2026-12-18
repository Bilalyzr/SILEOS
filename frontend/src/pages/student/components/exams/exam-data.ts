/** Queries over the real exam endpoints; shared by the exams and progress pages. */
import { useQueries, useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { httpStatus } from "./exam-helpers";
import type { CampusExam, ExamResult, ExamWithResult, ReevaluationRequest } from "./exam-types";

const root = (iid: number) => `/institutions/${iid}`;

/** Published exams for the student's batches only (the server filters; drafts never reach learners). */
export function useExamList(iid: number | undefined) {
  return useQuery({
    queryKey: ["student-exams", iid],
    enabled: !!iid,
    queryFn: async () => {
      const data = (await api.get<unknown>(`${root(iid as number)}/exams`)).data;
      return (Array.isArray(data) ? (data as CampusExam[]) : []).map((e) => ({ ...e, papers: Array.isArray(e.papers) ? e.papers : [] }));
    },
  });
}

/** One results/me call per published exam. A 404 means "no result for this exam yet", not a failure. */
export function useExamResults(iid: number | undefined, exams: CampusExam[] | undefined) {
  const published = (exams ?? []).filter((e) => e.status === "published");
  const queries = useQueries({
    queries: published.map((exam) => ({
      queryKey: ["student-exam-result", iid, exam.id],
      enabled: !!iid,
      retry: false,
      queryFn: async (): Promise<ExamResult | null> => {
        try {
          return (await api.get<ExamResult>(`${root(iid as number)}/exams/${exam.id}/results/me`)).data;
        } catch (error) {
          if (httpStatus(error) === 404) return null;
          throw error;
        }
      },
    })),
  });
  const rows: ExamWithResult[] = published.map((exam, i) => ({ exam, result: queries[i]?.data ?? null }));
  return {
    rows,
    isLoading: queries.some((q) => q.isLoading),
    isError: queries.some((q) => q.isError),
    error: queries.find((q) => q.isError)?.error ?? null,
    refetch: () => Promise.all(queries.filter((q) => q.isError).map((q) => q.refetch())),
  };
}

export function useReevaluations(iid: number) {
  return useQuery({
    queryKey: ["student-reevaluations", iid],
    retry: false,
    queryFn: async () => {
      const data = (await api.get<unknown>(`${root(iid)}/student/reevaluation-requests`)).data;
      return Array.isArray(data) ? (data as ReevaluationRequest[]) : [];
    },
  });
}
