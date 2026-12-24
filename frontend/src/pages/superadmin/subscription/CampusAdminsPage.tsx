/** /superadmin/campus-admins: the admin accounts linked to the subscription. */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { subscriptionApi } from "@/api/subscription";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import type { CampusAdminAccount, OneTimePassword, Subscription } from "@/types/subscription";
import { AdminForm } from "./AdminForm";
import { card, day, errorText, words } from "./format";
import { OneTimePasswordNote } from "./OneTimePasswordNote";
import { SubscriptionFrame } from "./SubscriptionFrame";

type Ask = { kind: "reset" | "status"; admin: CampusAdminAccount } | null;

function Body({ tenant }: { tenant: Subscription }) {
  const id = tenant.institutionId;
  const cache = useQueryClient();
  const admins = useQuery({ queryKey: ["sileos", "admins", id], queryFn: () => subscriptionApi.admins(id) });
  const [password, setPassword] = React.useState<OneTimePassword | null>(null);
  const [editing, setEditing] = React.useState<CampusAdminAccount | null>(null);
  const [ask, setAsk] = React.useState<Ask>(null);
  const action = useMutation({
    mutationFn: async (run: () => Promise<unknown>) => run(),
    onSuccess: (out) => {
      if (out && typeof out === "object" && "temporaryPassword" in out) setPassword(out as OneTimePassword);
      setAsk(null);
      setEditing(null);
      void cache.invalidateQueries({ queryKey: ["sileos"] });
    },
    onError: (e) => { setAsk(null); toast.error(errorText(e, "That did not work.")); },
  });
  const button = "rounded-lg border border-ink-900/15 px-3 py-1.5 text-sm";
  const confirm = () => ask && action.mutate(() => ask.kind === "reset" ? subscriptionApi.resetAccess(id, ask.admin.userId)
    : subscriptionApi.setAdminStatus(id, ask.admin.userId, ask.admin.status === "active" ? "suspended" : "active"));
  return (
    <>
      <OneTimePasswordNote value={password} onClose={() => setPassword(null)} />
      {admins.isError ? <p role="alert" className="text-sm text-red-600">The admins could not be loaded.</p> : null}
      {(admins.data ?? []).map((a) => (
        <section key={a.userId} className={card} aria-label={a.name}>
          <p className="font-semibold">{a.name}{a.primary ? " · Primary" : ""}</p>
          <p className="break-words text-sm text-ink-600">{a.email} · {words(a.memberRole)} · {words(a.status)} · last signed in {day(a.lastActiveAt)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={button} onClick={() => setEditing(a)}>Edit details</button>
            <button type="button" className={button} onClick={() => setAsk({ kind: "reset", admin: a })}>Reset password</button>
            <button type="button" className={button} onClick={() => setAsk({ kind: "status", admin: a })}>{a.status === "active" ? "Suspend" : "Restore"}</button>
            {a.primary ? null : <button type="button" className={button} onClick={() => action.mutate(() => subscriptionApi.makePrimary(id, a.userId))}>Make primary</button>}
          </div>
        </section>
      ))}
      <AdminForm key={editing?.userId ?? "new"} editing={editing} pending={action.isPending} onCancel={() => setEditing(null)}
        onSubmit={(body) => action.mutate(() => (editing ? subscriptionApi.editAdmin(id, editing.userId, body) : subscriptionApi.addAdmin(id, body)))} />
      <ConfirmModal open={!!ask} title={ask?.kind === "reset" ? "Reset this password?" : `${ask?.admin.status === "active" ? "Suspend" : "Restore"} ${ask?.admin.name}?`}
        message={ask?.kind === "reset" ? "The current password stops working and they are signed out." : "This changes whether they can sign in."}
        confirmLabel="Confirm" danger pending={action.isPending} onConfirm={confirm} onCancel={() => setAsk(null)} />
    </>
  );
}

export function CampusAdminsPage() {
  return <SubscriptionFrame title="Connected Campus Admin" subtitle="Who runs the campus on this subscription">{(t) => <Body tenant={t} />}</SubscriptionFrame>;
}
