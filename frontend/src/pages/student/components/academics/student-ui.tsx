/** Small shared bits for the student academics and courses pages. */
import type { ReactNode } from "react";
import { format, isValid, parseISO } from "date-fns";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";

export const studentRoot = (iid: number) => `/institutions/${iid}/student`;

/** Formats an ISO date/time, returning a dash for missing or invalid values. */
export function fmtDate(value: string | null | undefined, pattern = "PP"): string {
  if (!value) return "—";
  const parsed = parseISO(value);
  return isValid(parsed) ? format(parsed, pattern) : "—";
}

/** Loading / error-with-retry wrapper for one query. */
export function QueryBoundary({
  query,
  label,
  children,
}: {
  query: QueryLike;
  label: string;
  children: ReactNode;
}) {
  if (query.isLoading) return <CampusOsLoading label={`Loading ${label}`} />;
  if (query.isError) {
    return <CampusOsError message={errorMessage(query.error, `Could not load ${label}.`)} retry={() => void query.refetch()} />;
  }
  return <>{children}</>;
}

type QueryLike = { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown };

/** Merges several queries into one boundary state; Retry refetches only the failed ones. */
export function combineQueries(...queries: QueryLike[]): QueryLike {
  return {
    isLoading: queries.some((q) => q.isLoading),
    isError: queries.some((q) => q.isError),
    error: queries.find((q) => q.isError)?.error,
    refetch: () => queries.forEach((q) => { if (q.isError) void q.refetch(); }),
  };
}

/** Small labelled number card used by the attendance and assignment summaries. */
export function Stat({ label, value, tone = "text-ink-900" }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="rounded-lg border border-ink-900/10 bg-white p-4">
      <p className="text-xs text-ink-500">{label}</p>
      <p className={`text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

export function EmptyState({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="py-12 text-center text-ink-500">
      <div className="mx-auto mb-3 flex justify-center text-ink-300">{icon}</div>
      <p>{text}</p>
    </div>
  );
}
