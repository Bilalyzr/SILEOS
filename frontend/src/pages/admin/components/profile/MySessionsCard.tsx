/** The signed-in Superadmin's own sessions from the last 24 hours. */
import { useQuery } from "@tanstack/react-query";
import { governanceApi } from "@/api/governance";
import { useAuthStore } from "@/store/auth";
import { when } from "@/pages/administration/people-access/shared";

export function MySessionsCard() {
  const userId = useAuthStore((s) => s.user?.id);
  const sessions = useQuery({ queryKey: ["gov", "sessions"], queryFn: governanceApi.sessions });
  const mine = (sessions.data ?? []).filter((s) => String(s.userId) === String(userId));
  return (
    <section className="space-y-2 rounded-xl border border-ink-900/10 bg-white p-5" aria-label="Active sessions">
      <h2 className="text-base font-semibold text-ink-900">Active sessions</h2>
      {sessions.isError ? <p role="alert" className="text-sm text-red-600">Your sessions could not be loaded.</p> : null}
      {sessions.data && !mine.length ? <p className="text-sm text-ink-600">No session activity in the last 24 hours.</p> : null}
      <ul className="divide-y divide-ink-900/10 text-sm">
        {mine.map((s) => (
          <li key={s.sessionId} className="py-2">
            <span className="font-medium">{s.isCurrent ? "This device" : "Another device"}</span>
            <span className="block break-words text-xs text-ink-500">{s.ipAddress || "Unknown address"} · {when(s.lastActiveAt, "—")} · {s.userAgent}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
