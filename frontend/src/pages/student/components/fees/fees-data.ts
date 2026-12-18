/** Queries behind /student/fees and the member-id lookup the other student pages reuse. */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { normalizeFinance, normalizeRebates, normalizeTuition } from "./fees-helpers";
import type { MyFinance } from "./fees-helpers";

const root = (iid: number) => `/institutions/${iid}`;

/** Primary ledger: the student's tuition accounts (also exposes the student's own member id). */
export function useTuition(iid: number | undefined) {
  return useQuery({
    queryKey: ["student-tuition", iid],
    enabled: !!iid,
    queryFn: async () => normalizeTuition((await api.get<unknown>(`${root(iid as number)}/fees/me`)).data),
  });
}

/** Secondary ledger: finance invoices, concessions, refunds and clearance (real, but may be empty). */
export function useFinance(iid: number | undefined) {
  return useQuery({
    queryKey: ["student-fees", iid],
    enabled: !!iid,
    queryFn: async () => normalizeFinance((await api.get<Partial<MyFinance>>(`${root(iid as number)}/finance/my`)).data),
  });
}

export function useOnlineStatus(iid: number | undefined) {
  return useQuery({
    queryKey: ["student-fees-online", iid],
    enabled: !!iid,
    retry: false,
    queryFn: async () => {
      const data = (await api.get<{ ready?: boolean }>(`${root(iid as number)}/fees/online/status`)).data;
      return data?.ready === true;
    },
  });
}

export function useRebates(iid: number | undefined) {
  return useQuery({
    queryKey: ["student-mess-rebates", iid],
    enabled: !!iid,
    queryFn: async () => normalizeRebates((await api.get<unknown>(`${root(iid as number)}/hostel/mess/rebates`)).data),
  });
}

/** The student's own campus-member id, or null when the tuition ledger does not expose one. */
export function useStudentMemberId(iid: number | undefined): number | null {
  return useTuition(iid).data?.memberId ?? null;
}
