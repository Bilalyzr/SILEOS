/** Who is signed in now (last 24 hours), with revoke and sign-out-everyone controls. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { peopleAccessApi } from "@/api/people-access";
import { usePermission } from "@/auth/rbac/usePermission";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import type { ActiveUserSession } from "@/types/governance";
import { errorText, SESSIONS_KEY, when } from "./shared";

export function ActiveSessionsTab() {
  const client = useQueryClient();
  const platform = usePermission().role === "superadmin"; // signing out everyone reaches every campus
  const sessions = useQuery({ queryKey: SESSIONS_KEY, queryFn: governanceApi.sessions, refetchInterval: 60_000 });
  const [target, setTarget] = React.useState<ActiveUserSession | "all" | null>(null);
  const [pending, setPending] = React.useState(false);

  const confirm = async () => {
    if (!target) return;
    setPending(true);
    try {
      if (target === "all") toast.success(`${(await peopleAccessApi.forceLogoutAll()).accounts} accounts signed out`);
      else { await governanceApi.revokeSession(target.sessionId); toast.success(`${target.userName} signed out`); }
      await client.invalidateQueries({ queryKey: ["people-access"] });
    } catch (error) {
      toast.error(errorText(error, "The session could not be revoked."));
    } finally {
      setPending(false);
      setTarget(null);
    }
  };

  const columns: DataTableColumn<ActiveUserSession>[] = [
    { key: "userName", header: "User", render: (s) => <span>{s.userName}{s.isCurrent ? " (you, now)" : ""}</span> },
    { key: "role", header: "Role" },
    { key: "userAgent", header: "Device / browser", render: (s) => <span className="block max-w-xs truncate text-xs" title={s.userAgent}>{s.userAgent || "Unknown"}</span> },
    { key: "ipAddress", header: "IP" },
    { key: "lastActiveAt", header: "Last active", render: (s) => <span className="text-xs">{when(s.lastActiveAt, "")}</span> },
    { key: "actions", header: "", render: (s) => (s.isCurrent ? null : <Button type="button" variant="outline" onClick={() => setTarget(s)}>Revoke Session</Button>) },
  ];

  return (
    <div className="space-y-3">
      {platform ? (
        <div className="flex justify-end">
          <Button type="button" className="bg-red-600 hover:bg-red-700" onClick={() => setTarget("all")}>Force Logout All Non-Superadmin Sessions</Button>
        </div>
      ) : null}
      {sessions.isError ? <p role="alert" className="text-sm text-red-600">{errorText(sessions.error, "Sessions could not be loaded.")}</p> : (
        <DataTable<ActiveUserSession> rows={sessions.data ?? []} columns={columns} loading={sessions.isLoading} rowKey={(s) => s.sessionId}
          searchKeys={["userName", "role", "ipAddress"]} emptyTitle="No active sessions recorded" />
      )}
      <ConfirmModal
        open={!!target}
        title={target === "all" ? "Sign out everyone" : "Revoke session"}
        message={target === "all"
          ? "Every account except Super Admins is signed out on all devices. Unsaved work in their browsers may be lost."
          : `${target?.userName ?? ""} is signed out on all devices, not only this one.`}
        confirmLabel={target === "all" ? "Sign out everyone" : "Revoke"}
        danger
        pending={pending}
        onConfirm={() => void confirm()}
        onCancel={() => setTarget(null)}
      />
    </div>
  );
}
