/** Query hooks shared by the hostel screens. One key family, so one call refreshes everything. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { hostelApi, type RollSession } from "@/api/campus-hostel";
import { institutionApi } from "@/api/institutions";

const key = (name: string, iid: number) => ["hostel", name, iid] as const;

export const useBlocks = (iid: number) => useQuery({ queryKey: key("blocks", iid), queryFn: () => hostelApi.blocks(iid) });
export const useOccupancy = (iid: number) => useQuery({ queryKey: key("occupancy", iid), queryFn: () => hostelApi.occupancy(iid) });
export const useCandidates = (iid: number) => useQuery({ queryKey: key("candidates", iid), queryFn: () => hostelApi.candidates(iid) });
export const useResidents = (iid: number) => useQuery({ queryKey: key("residents", iid), queryFn: () => hostelApi.residents(iid) });
export const useArchive = (iid: number) => useQuery({ queryKey: key("archive", iid), queryFn: () => hostelApi.archive(iid) });
export const useTransfers = (iid: number) => useQuery({ queryKey: key("transfers", iid), queryFn: () => hostelApi.transfers(iid) });
export const useVisitors = (iid: number) => useQuery({ queryKey: key("visitors", iid), queryFn: () => hostelApi.visitors(iid) });
export const useMenu = (iid: number) => useQuery({ queryKey: key("menu", iid), queryFn: () => hostelApi.menu(iid) });
export const useHeadcount = (iid: number, blockId: number | null) =>
  useQuery({ queryKey: ["hostel", "headcount", iid, blockId], queryFn: () => hostelApi.headcount(iid, { block_id: blockId ?? undefined }), refetchInterval: 60_000 });
export const useGuestMeals = (iid: number) => useQuery({ queryKey: key("guests", iid), queryFn: () => hostelApi.guestMeals(iid) });
export const useRebates = (iid: number) => useQuery({ queryKey: key("rebates", iid), queryFn: () => hostelApi.rebates(iid) });
export const useFeedback = (iid: number) => useQuery({ queryKey: key("feedback", iid), queryFn: () => hostelApi.messFeedback(iid) });
export const useMealPlans = (iid: number) => useQuery({ queryKey: key("plans", iid), queryFn: () => hostelApi.mealPlans(iid) });
export const useComplaints = (iid: number, enabled = true) =>
  useQuery({ queryKey: key("complaints", iid), queryFn: () => hostelApi.complaints(iid), enabled });

/** Wardens of this campus, for the "Warden" choice on a block. Reuses the overview the workspace already loaded. */
export function useWardens(iid: number) {
  const overview = useQuery({ queryKey: ["institution-overview", iid], queryFn: () => institutionApi.overview(iid) });
  return (overview.data?.members ?? []).filter((m) => m.role === "warden" && m.status === "active");
}

/** Who a complaint can be assigned to: the same roles the API accepts. There is no separate technician role. */
export function useAssignees(iid: number) {
  const overview = useQuery({ queryKey: ["institution-overview", iid], queryFn: () => institutionApi.overview(iid) });
  return (overview.data?.members ?? []).filter((m) => ["warden", "teacher", "admin", "owner"].includes(m.role) && m.status === "active");
}

/** Refresh every hostel list after a change (a transfer touches blocks, residents and history at once). */
export function useRefreshHostel(iid: number) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ predicate: (q) => q.queryKey[0] === "hostel" && q.queryKey[2] === iid });
}

export const usePasses = (iid: number) => useQuery({ queryKey: key("passes", iid), queryFn: () => hostelApi.passes(iid), refetchInterval: 60_000 });

/** Opens (or reuses) the roll call for a block, day and session and returns it with its entries. Opening is idempotent. */
export const useRollSession = (iid: number, blockId: number | null, day: string, session: RollSession) =>
  useQuery({
    queryKey: ["hostel", "rollcall", iid, blockId, day, session],
    queryFn: () => hostelApi.openRollCall(iid, { block_id: blockId!, session_type: session, call_date: day }),
    enabled: blockId !== null,
  });

export const useRollHistory = (iid: number, from: string, to: string) =>
  useQuery({ queryKey: ["hostel", "rollhistory", iid, from, to], queryFn: () => hostelApi.rollCalls(iid, { date_from: from, date_to: to }) });

export const useAbsences = (iid: number, from: string, to: string, memberId: number | null) =>
  useQuery({ queryKey: ["hostel", "absences", iid, from, to, memberId], queryFn: () => hostelApi.rollAbsences(iid, { date_from: from, date_to: to, member_id: memberId ?? undefined }) });
