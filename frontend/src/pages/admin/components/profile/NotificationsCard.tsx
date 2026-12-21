import { useMutation, useQueryClient } from "@tanstack/react-query";
import { campusOps } from "@/api/campus-admin-ops";
import type { AdminProfile } from "@/types/campus-ops";
import { notify } from "../shared/kit";
import { profileKey } from "./profileKey";

const PREFS = [
  { key: "email", field: "notify_email", label: "Email notifications" },
  { key: "push", field: "notify_push", label: "Push notifications" },
  { key: "digest", field: "notify_digest", label: "Daily digest" },
] as const;

/** Each toggle saves at once. The platform account keeps none per campus, so it sees a note instead. */
export function NotificationsCard({ institutionId, p }: { institutionId: number; p: AdminProfile }) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (body: object) => campusOps.saveProfile(institutionId, body),
    onSuccess: (data) => qc.setQueryData(profileKey(institutionId), data),
    onError: notify.fail,
  });
  return (
    <section className="space-y-2 rounded-xl border border-ink-900/10 bg-white p-5" aria-label="Notification preferences">
      <h2 className="text-base font-semibold text-ink-900">Notification preferences</h2>
      {p.notifications === null ? <p className="text-sm text-ink-600">The platform account does not keep per-campus notification settings.</p> : PREFS.map((n) => (
        <label key={n.key} className="flex items-center gap-2 text-sm text-ink-800">
          <input type="checkbox" role="switch" className="h-4 w-4 accent-copper-500" checked={p.notifications![n.key]} disabled={save.isPending} onChange={(e) => save.mutate({ [n.field]: e.target.checked })} />
          {n.label}
        </label>
      ))}
    </section>
  );
}
