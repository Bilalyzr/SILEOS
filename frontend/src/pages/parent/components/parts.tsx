/** Shared by the parent pages: child-scoped queries, loading/error states and small formatters. */
import type { ReactNode } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { format, isValid, parseISO } from "date-fns";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import type { ParentChild } from "@/types/parent";
import { childKey } from "../context/ParentChildContext";

/** The key carries the child, so one child's data can never be shown under another's name. */
export const useChildQuery = <T,>(child: ParentChild, resource: string, read: (studentId: number, institutionId?: number) => Promise<T>, refetchInterval?: number) =>
  useQuery({ queryKey: ["parent-child", childKey(child), resource], queryFn: () => read(child.student_id, child.institution_id), refetchInterval });

export function Skeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading">
      {[1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />)}
    </div>
  );
}

export function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.isError) return <CampusOsError message="Could not load this section." retry={() => void query.refetch()} />;
  if (query.data === undefined) return <Skeleton />;
  return <>{children(query.data)}</>;
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">{children}</p>;
}

export function Figure({ label, value, warn }: { label: string; value: ReactNode; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`mt-1 text-xl font-bold tabular-nums ${warn ? "text-red-600" : "text-[#0F172A]"}`}>{value}</dd>
    </div>
  );
}

export function day(value: string | null | undefined, pattern = "d MMM yyyy") {
  const date = value ? parseISO(value) : null;
  return date && isValid(date) ? format(date, pattern) : "—";
}

export const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
