/** Query hooks shared by the hostel screens. One key family, so one call refreshes everything. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { hostelApi } from "@/api/campus-hostel";
import { institutionApi } from "@/api/institutions";

const key = (name: string, iid: number) => ["hostel", name, iid] as const;

export const useBlocks = (iid: number) => useQuery({ queryKey: key("blocks", iid), queryFn: () => hostelApi.blocks(iid) });
export const useOccupancy = (iid: number) => useQuery({ queryKey: key("occupancy", iid), queryFn: () => hostelApi.occupancy(iid) });
export const useCandidates = (iid: number) => useQuery({ queryKey: key("candidates", iid), queryFn: () => hostelApi.candidates(iid) });
export const useResidents = (iid: number) => useQuery({ queryKey: key("residents", iid), queryFn: () => hostelApi.residents(iid) });
export const useArchive = (iid: number) => useQuery({ queryKey: key("archive", iid), queryFn: () => hostelApi.archive(iid) });
export const useTransfers = (iid: number) => useQuery({ queryKey: key("transfers", iid), queryFn: () => hostelApi.transfers(iid) });
export const useVisitors = (iid: number) => useQuery({ queryKey: key("visitors", iid), queryFn: () => hostelApi.visitors(iid) });
export const useMealPlans = (iid: number) => useQuery({ queryKey: key("plans", iid), queryFn: () => hostelApi.mealPlans(iid) });
export const useComplaints = (iid: number, enabled = true) =>
  useQuery({ queryKey: key("complaints", iid), queryFn: () => hostelApi.complaints(iid), enabled });

/** Wardens of this campus, for the "Warden" choice on a block. Reuses the overview the workspace already loaded. */
export function useWardens(iid: number) {
  const overview = useQuery({ queryKey: ["institution-overview", iid], queryFn: () => institutionApi.overview(iid) });
  return (overview.data?.members ?? []).filter((m) => m.role === "warden" && m.status === "active");
}

/** Refresh every hostel list after a change (a transfer touches blocks, residents and history at once). */
export function useRefreshHostel(iid: number) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ predicate: (q) => q.queryKey[0] === "hostel" && q.queryKey[2] === iid });
}
