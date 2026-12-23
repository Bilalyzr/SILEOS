/** Provision users and manage pending invitations. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { peopleAccessApi } from "@/api/people-access";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import type { AccessInvitation } from "@/types/people-access";
import { ProvisionDialog } from "./ProvisionDialog";
import { errorText, INVITES_KEY, when } from "./shared";

export function InvitationsTab() {
  const client = useQueryClient();
  const invites = useQuery({ queryKey: INVITES_KEY, queryFn: peopleAccessApi.invitations });
  const [adding, setAdding] = React.useState(false);
  const [revoking, setRevoking] = React.useState<AccessInvitation | null>(null);

  const act = async (call: () => Promise<unknown>, done: string) => {
    try {
      await call();
      await client.invalidateQueries({ queryKey: ["people-access"] });
      toast.success(done);
    } catch (error) {
      toast.error(errorText(error, "The invitation could not be updated."));
    } finally {
      setRevoking(null);
    }
  };

  const columns: DataTableColumn<AccessInvitation>[] = [
    { key: "email", header: "Email" },
    { key: "role", header: "Role" },
    { key: "institution", header: "Campus" },
    { key: "expiresAt", header: "Expires", render: (i) => (i.expired ? <StatusBadge status="overdue" label="expired" /> : <span className="text-xs">{when(i.expiresAt)}</span>) },
    { key: "actions", header: "", render: (i) => (
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => void act(() => peopleAccessApi.resendInvitation(i.id), "Invitation renewed for 7 days")}>Resend</Button>
        <Button type="button" variant="outline" onClick={() => setRevoking(i)}>Revoke</Button>
      </div>
    ) },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-600">Invitations are answered from the account inbox; no email is sent. Resend restarts the 7 days.</p>
        <Button type="button" onClick={() => setAdding(true)}>Invite / Provision User</Button>
      </div>
      {invites.isError ? <p role="alert" className="text-sm text-red-600">{errorText(invites.error, "Invitations could not be loaded.")}</p> : (
        <DataTable<AccessInvitation> rows={invites.data ?? []} columns={columns} loading={invites.isLoading} rowKey={(i) => i.id}
          searchKeys={["email", "institution"]} emptyTitle="No pending invitations" />
      )}
      <ProvisionDialog open={adding} onClose={() => setAdding(false)} />
      <ConfirmModal open={!!revoking} title="Revoke invitation" message={`${revoking?.email ?? ""} will no longer be able to accept it.`} confirmLabel="Revoke" danger
        onCancel={() => setRevoking(null)} onConfirm={() => revoking && void act(() => peopleAccessApi.revokeInvitation(revoking.id), "Invitation revoked")} />
    </div>
  );
}
