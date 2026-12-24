/** Upgrade requests sent by campus admins, waiting for the platform owner. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { institutionApi } from "@/api/institutions";
import { card, day, errorText, words } from "./format";

export function UpgradeRequests({ institutionId }: { institutionId: number }) {
  const cache = useQueryClient();
  const requests = useQuery({ queryKey: ["sileos", "plan-requests"], queryFn: institutionApi.platformRequests });
  const review = useMutation({
    mutationFn: (v: { id: number; status: string }) => institutionApi.reviewRequest(v.id, v.status, ""),
    onSuccess: () => void cache.invalidateQueries({ queryKey: ["sileos"] }),
    onError: (e) => toast.error(errorText(e, "The request was not updated.")),
  });
  const waiting = (requests.data ?? []).filter((r) => r.institution_id === institutionId && r.status === "pending");
  if (!waiting.length) return null;
  return (
    <section className={card} aria-label="Upgrade requests">
      <h2 className="mb-2 font-semibold">Upgrade requests</h2>
      <ul className="divide-y divide-ink-900/10 text-sm">
        {waiting.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="break-words">{words(r.plan === "campus" ? "growth" : r.plan)} · {r.contact_email} · {day(r.created_at)}{r.note ? ` · ${r.note}` : ""}</span>
            <span className="space-x-3">
              <button type="button" className="underline" onClick={() => review.mutate({ id: r.id, status: "reviewed" })}>Mark handled</button>
              <button type="button" className="underline" onClick={() => review.mutate({ id: r.id, status: "declined" })}>Decline</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
