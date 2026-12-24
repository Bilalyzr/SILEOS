/** Loads this account's saved role limits into the permission engine (on sign-in and when the window regains focus). */
import * as React from "react";
import { peopleAccessApi } from "@/api/people-access";
import { setDisabledModules, setRevokedPermissions } from "@/config/permissions";
import { useAuthStore } from "@/store/auth";
import { useSubscriptionLock } from "@/store/subscription-lock";

export function PermissionSync() {
  const userId = useAuthStore((s) => s.user?.id);
  const role = useAuthStore((s) => s.user?.role);

  React.useEffect(() => {
    setDisabledModules([]); // never carry one account's campus into the next
    useSubscriptionLock.getState().setSuspended(false);
    const raw = (role ?? "").toLowerCase();
    if (!userId || !raw.startsWith("camp_")) return;
    let live = true;
    // On failure the defaults stay: the server decides access either way.
    const load = () => peopleAccessApi.myPermissions()
      .then((mine) => {
        if (!live) return;
        setDisabledModules(mine.disabledModules ?? []);
        useSubscriptionLock.getState().setSuspended(mine.subscriptionStatus === "SUSPENDED");
        if (mine.role) setRevokedPermissions(mine.role, mine.revoked);
      })
      .catch(() => undefined);
    void load();
    window.addEventListener("focus", load);
    return () => { live = false; window.removeEventListener("focus", load); };
  }, [userId, role]);

  return null;
}
