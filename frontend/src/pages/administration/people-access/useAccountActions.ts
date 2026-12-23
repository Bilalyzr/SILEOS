/** Suspend/restore, forced sign-out and View-as for one account, each behind a confirmation. */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { peopleAccessApi } from "@/api/people-access";
import { CAMPUS_LANDING_ROUTE } from "@/auth/rbac/usePermission";
import { normalizeCampusRole } from "@/config/roles";
import { campusImpersonationService } from "@/services/impersonationService";
import { useAuthStore } from "@/store/auth";
import type { AccessAccount } from "@/types/people-access";
import { errorText, roleLabel } from "./shared";

export type AccountAction = "suspend" | "restore" | "logout" | "viewAs";

export const ACTION_COPY: Record<AccountAction, { title: string; confirm: string; danger: boolean; message: (a: AccessAccount) => string }> = {
  suspend: { title: "Suspend account", confirm: "Suspend", danger: true,
    message: (a) => `${a.name} will be signed out everywhere and cannot sign in until restored. This is audited.` },
  restore: { title: "Restore account", confirm: "Restore", danger: false,
    message: (a) => `${a.name} will be able to sign in again. This is audited.` },
  logout: { title: "Force logout", confirm: "Sign out everywhere", danger: true,
    message: (a) => `Every session of ${a.name}, on all devices, ends now. They can sign in again.` },
  viewAs: { title: "View as this account", confirm: "Open session", danger: false,
    message: (a) => `You will open a 30-minute Campus OS session as ${a.name} (${roleLabel(a.role)}). It is recorded in the impersonation log.` },
};

export function useAccountActions() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const startImpersonation = useAuthStore((s) => s.startCampusImpersonation);
  const [asked, setAsked] = React.useState<{ action: AccountAction; account: AccessAccount } | null>(null);
  const [pending, setPending] = React.useState(false);

  const run = async () => {
    if (!asked) return;
    const { action, account } = asked;
    setPending(true);
    try {
      if (action === "viewAs") {
        const res = await campusImpersonationService.start(account.userId);
        const { id, display_name, role, email } = res.target;
        startImpersonation({ id, display_name, role, email }, res.access_token);
        navigate(CAMPUS_LANDING_ROUTE[normalizeCampusRole(role)] ?? "/institutions");
      } else {
        if (action === "logout") await peopleAccessApi.forceLogout(account.userId);
        else await peopleAccessApi.setStatus(account.userId, action === "suspend" ? "suspended" : "active");
        await client.invalidateQueries({ queryKey: ["people-access"] });
      }
      toast.success(`${ACTION_COPY[action].title}: ${account.name}`);
    } catch (error) {
      toast.error(errorText(error, "The action could not be completed."));
    } finally {
      setPending(false);
      setAsked(null);
    }
  };

  return { asked, pending, run, cancel: () => setAsked(null), ask: (action: AccountAction, account: AccessAccount) => setAsked({ action, account }) };
}
