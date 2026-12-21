import { useQuery } from "@tanstack/react-query";
import { campusOps } from "@/api/campus-admin-ops";

export const settingsKey = (id: number) => ["desk-settings", id] as const;
export const useSettings = (institutionId: number) => useQuery({ queryKey: settingsKey(institutionId), queryFn: () => campusOps.settings(institutionId) });
