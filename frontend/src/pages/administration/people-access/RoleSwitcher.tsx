/** Change one account's role, confirmed first. The server's refusals (last Superadmin, owner, delegate cap) show inline. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { peopleAccessApi } from "@/api/people-access";
import { usePermission } from "@/auth/rbac/usePermission";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { Button } from "@/components/ui/button";
import type { CampusRoleKey } from "@/config/roles";
import type { AccessAccount } from "@/types/people-access";
import { errorText, ROLE_OPTIONS, roleLabel } from "./shared";

export function RoleSwitcher({ account, onChanged }: { account: AccessAccount; onChanged: (a: AccessAccount) => void }) {
  const client = useQueryClient();
  const platform = usePermission().role === "superadmin";
  const [role, setRole] = React.useState<CampusRoleKey>(account.role);
  const [campus, setCampus] = React.useState("");
  const [asking, setAsking] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState("");
  const needsCampus = role !== "superadmin" && account.memberships.length === 0;
  const campuses = useQuery({ queryKey: ["people-access", "institutions"], queryFn: peopleAccessApi.institutions, enabled: needsCampus });

  const commit = async () => {
    setPending(true);
    setError("");
    try {
      const updated = await peopleAccessApi.changeRole(account.userId, role, needsCampus ? Number(campus) : undefined);
      await client.invalidateQueries({ queryKey: ["people-access"] });
      toast.success(`${updated.name} is now ${roleLabel(updated.role)}`);
      onChanged(updated);
    } catch (e) {
      setError(errorText(e, "The role could not be changed."));
    } finally {
      setPending(false);
      setAsking(false);
    }
  };

  return (
    <section className="space-y-2">
      <h3 className="font-semibold text-ink-900">Role</h3>
      <div className="flex flex-wrap gap-2">
        <select aria-label="New role" value={role} onChange={(e) => { setRole(e.target.value as CampusRoleKey); setError(""); }} className="rounded-lg border border-ink-900/10 px-3 py-2">
          {ROLE_OPTIONS.filter((o) => platform || o.value !== "superadmin").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {needsCampus ? (
          <select aria-label="Campus" value={campus} onChange={(e) => setCampus(e.target.value)} className="rounded-lg border border-ink-900/10 px-3 py-2">
            <option value="">Choose campus…</option>
            {(campuses.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        ) : null}
        <Button type="button" disabled={role === account.role || (needsCampus && !campus)} onClick={() => setAsking(true)}>Change role</Button>
      </div>
      {error ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{error}</p> : null}
      <ConfirmModal
        open={asking}
        title="Change privileges"
        message={`${account.name} moves from ${roleLabel(account.role)} to ${roleLabel(role)} and is signed out everywhere.`}
        confirmLabel="Change role"
        danger
        pending={pending}
        onConfirm={() => void commit()}
        onCancel={() => setAsking(false)}
      />
    </section>
  );
}
