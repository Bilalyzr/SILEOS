/** Notification choices, password and sign out. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth";
import type { ParentPrefs } from "@/types/parent";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { Loaded } from "./parts";

const TOGGLES: [Exclude<keyof ParentPrefs, "channels">, string][] = [
  ["absent_alert", "Daily Absence Alert"],
  ["low_attendance_alert", "Attendance <75%"],
  ["fee_due_reminder", "Fee Due Reminder"],
  ["gate_pass_request", "Gate Pass Approval Request"],
  ["bus_delay_alert", "Bus Delay Alert"],
  ["exam_result_published", "Result Published"],
];

const CHANNELS: [keyof ParentPrefs["channels"], string][] = [["in_app", "In the app"], ["email", "Email"], ["sms", "Text message (SMS)"]];

export function ParentSecurityPrefsCard() {
  const client = useQueryClient();
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["parent-preferences"], queryFn: parentService.preferences });
  const save = useMutation({
    mutationFn: (next: ParentPrefs) => parentService.savePreferences(next),
    onSuccess: (next) => client.setQueryData(["parent-preferences"], next),
  });
  return (
    <section aria-label="Security and notifications" className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-4 lg:grid-cols-2">
      <div className="text-sm text-slate-700">
        <h2 className="font-semibold text-[#0F172A]">Notifications</h2>
        <p className="text-xs text-slate-500">Your choices are saved. Alerts by email or text are not being sent yet.</p>
        <Loaded query={query}>
          {(prefs) => (
            <ul className="mt-2 space-y-2">
              {TOGGLES.map(([key, label]) => (
                <li key={key}>
                  <label className="flex items-center justify-between gap-3">
                    {label}
                    <input type="checkbox" checked={prefs[key]} disabled={save.isPending} onChange={(e) => save.mutate({ ...prefs, [key]: e.target.checked })} />
                  </label>
                </li>
              ))}
              <li className="pt-2 text-xs font-semibold text-slate-500">Send them by</li>
              {CHANNELS.map(([key, label]) => (
                <li key={key}>
                  <label className="flex items-center justify-between gap-3">
                    {label}
                    <input type="checkbox" checked={!!prefs.channels?.[key]} disabled={save.isPending}
                      onChange={(e) => save.mutate({ ...prefs, channels: { ...prefs.channels, [key]: e.target.checked } })} />
                  </label>
                </li>
              ))}
            </ul>
          )}
        </Loaded>
        {save.isError && <p role="alert" className="text-red-600">{errorMessage(save.error, "Could not save that choice.")}</p>}
        <Button variant="outline" className="mt-4" onClick={() => { logout(); navigate("/login/campus", { replace: true }); }}>Sign Out</Button>
      </div>
      <ChangePasswordForm />
    </section>
  );
}
