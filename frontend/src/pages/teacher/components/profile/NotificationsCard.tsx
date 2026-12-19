/** Notification preference toggles (each saved immediately via PATCH). */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { keys, patchProfile } from "./profile-api";
import type { ProfilePatch, TeacherProfileData } from "./profile-types";

const PREFS: { key: keyof TeacherProfileData["notifications"]; field: keyof ProfilePatch; label: string }[] = [
  { key: "email", field: "notify_email", label: "Email notifications" },
  { key: "push", field: "notify_push", label: "Push notifications" },
  { key: "digest", field: "notify_digest", label: "Daily digest" },
];

export function NotificationsCard({ iid, p }: { iid: number; p: TeacherProfileData }) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (body: ProfilePatch) => patchProfile(iid, body),
    onSuccess: (data) => client.setQueryData(keys.profile(iid), data),
  });
  return (
    <section className="space-y-2 rounded-xl border border-ink-900/10 bg-white p-5" aria-label="Notification preferences">
      <h2 className="text-base font-semibold text-ink-900">Notification preferences</h2>
      {PREFS.map((n) => (
        <label key={n.key} className="flex items-center gap-2 text-sm text-ink-800">
          <input type="checkbox" role="switch" className="h-4 w-4 accent-copper-500" checked={p.notifications[n.key]} disabled={save.isPending}
            onChange={(e) => save.mutate({ [n.field]: e.target.checked })} />
          {n.label}
        </label>
      ))}
      {save.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(save.error, "Could not save your preferences.")}</p> : null}
    </section>
  );
}
