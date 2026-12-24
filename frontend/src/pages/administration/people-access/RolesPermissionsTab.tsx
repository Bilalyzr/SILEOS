/** Choose a role, switch default permissions off or back on, save. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { peopleAccessApi } from "@/api/people-access";
import { usePermission } from "@/auth/rbac/usePermission";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { Button } from "@/components/ui/button";
import { setRevokedPermissions } from "@/config/permissions";
import type { CampusRoleKey } from "@/config/roles";
import { PermissionMatrix } from "./PermissionMatrix";
import { gridFor } from "./permissionGrid";
import { errorText, PERMISSIONS_KEY, ROLE_OPTIONS, roleLabel } from "./shared";

export function RolesPermissionsTab() {
  const client = useQueryClient();
  const saved = useQuery({ queryKey: PERMISSIONS_KEY, queryFn: peopleAccessApi.permissions });
  const [role, setRole] = React.useState<CampusRoleKey>("camp_teacher");
  const platform = usePermission().role === "superadmin";
  const [draft, setDraft] = React.useState<Set<string> | null>(null);
  const [resetting, setResetting] = React.useState(false);
  const [pending, setPending] = React.useState(false);

  const stored = React.useMemo(() => new Set(saved.data?.[role] ?? []), [saved.data, role]);
  const off = draft ?? stored;
  const dirty = !!draft && (draft.size !== stored.size || [...draft].some((key) => !stored.has(key)));
  const locked = role === "superadmin" || (!platform && role === "admin");

  const commit = async (call: () => Promise<{ role: CampusRoleKey; revoked: string[] }>, done: string) => {
    setPending(true);
    try {
      const result = await call();
      setRevokedPermissions(result.role, result.revoked); // this browser follows at once
      await client.invalidateQueries({ queryKey: ["people-access"] });
      setDraft(null);
      toast.success(done);
    } catch (error) {
      toast.error(errorText(error, "The permissions could not be saved."));
    } finally {
      setPending(false);
      setResetting(false);
    }
  };

  if (saved.isError) return <p role="alert" className="text-sm text-red-600">{errorText(saved.error, "Permissions could not be loaded.")}</p>;
  if (!saved.data) return <p className="text-sm text-ink-500">Loading permissions…</p>;

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Role" className="flex flex-wrap gap-2">
        {ROLE_OPTIONS.filter((o) => platform || o.value !== "superadmin").map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={role === o.value} onClick={() => { setRole(o.value); setDraft(null); }}
            className={`rounded-full border px-3 py-1.5 text-sm ${role === o.value ? "border-orange-500 bg-orange-50 font-semibold" : "border-ink-900/10"}`}>
            {o.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-ink-600">
        {locked
          ? "Admin and Super Admin permissions are set by SILEOS and cannot be changed here."
          : "Switches remove or restore this role's default permissions. They control what the app shows and opens; the server's own access rules do not change."}
      </p>
      <PermissionMatrix groups={gridFor(role)} off={off} locked={locked} onChange={setDraft} />
      {locked ? null : (
        <div className="sticky bottom-0 flex items-center justify-between gap-3 rounded-xl border border-ink-900/10 bg-white p-3">
          <span className="text-sm text-ink-600">{dirty ? "Unsaved changes" : `${stored.size} switched off for ${roleLabel(role)}`}</span>
          <span className="flex gap-2">
            <Button type="button" variant="outline" disabled={pending || stored.size === 0} onClick={() => setResetting(true)}>Reset to Default</Button>
            <Button type="button" disabled={pending || !dirty} onClick={() => void commit(() => peopleAccessApi.savePermissions(role, [...off]), "Permissions saved")}>Save Changes</Button>
          </span>
        </div>
      )}
      <ConfirmModal open={resetting} title="Reset to default" message={`Every permission switched off for ${roleLabel(role)} comes back on.`}
        confirmLabel="Reset" pending={pending} onCancel={() => setResetting(false)}
        onConfirm={() => void commit(() => peopleAccessApi.resetPermissions(role), "Permissions reset")} />
    </div>
  );
}
