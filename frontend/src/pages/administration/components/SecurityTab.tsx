/** Platform-wide security policy, then the sessions panel from People & Access. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { Button } from "@/components/ui/button";
import type { SecurityPolicy } from "@/types/governance";
import { ActiveSessionsTab } from "../people-access/ActiveSessionsTab";
import { errorText } from "../people-access/shared";
import { CARD, FIELD } from "./ui";

export function SecurityTab() {
  const client = useQueryClient();
  const policy = useQuery({ queryKey: ["gov", "policy"], queryFn: governanceApi.securityPolicy });
  const [draft, setDraft] = React.useState<SecurityPolicy | null>(null);
  const value = draft ?? policy.data;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!value) return;
    const { maintenanceMode: _kept, ...body } = value;
    try {
      client.setQueryData(["gov", "policy"], await governanceApi.saveSecurityPolicy(body));
      setDraft(null);
      toast.success("Policy saved");
    } catch (error) {
      toast.error(errorText(error, "The policy could not be saved."));
    }
  };
  const number = (key: "minPasswordLength" | "sessionTimeoutMinutes" | "maxFailedLogins", label: string, min: number, max: number) => value && (
    <label className="text-xs font-medium text-ink-600">{label}
      <input type="number" required min={min} max={max} className={FIELD} value={value[key]} onChange={(e) => setDraft({ ...value, [key]: Number(e.target.value) })} />
    </label>
  );

  return (
    <div className="space-y-4">
      {policy.isError ? <p role="alert" className="text-sm text-red-600">The security policy could not be loaded.</p> : null}
      {value ? (
        <form onSubmit={(e) => void save(e)} className={`${CARD} grid gap-3 sm:grid-cols-3`}>
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 sm:col-span-3">These rules are saved but not enforced at sign-in yet.</p>
          {number("minPasswordLength", "Minimum password length", 8, 64)}
          {number("sessionTimeoutMinutes", "Session timeout (minutes)", 5, 10080)}
          {number("maxFailedLogins", "Failed logins before lockout", 3, 20)}
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={value.requireSpecialChar} onChange={(e) => setDraft({ ...value, requireSpecialChar: e.target.checked })} />Require a special character
          </label>
          <div className="text-right"><Button type="submit" disabled={!draft}>Save policy</Button></div>
        </form>
      ) : null}
      <ActiveSessionsTab />
    </div>
  );
}
