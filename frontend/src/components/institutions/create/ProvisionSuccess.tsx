/** After creating: where the institution lives and how its owner gets in. */
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import type { ProvisionResponse } from "./types";

const STATUS = { INVITED: "Invited: waiting for them to set a password", TEMP_PASSWORD: "Account ready with a temporary password", LINKED: "Existing account linked", SELF: "You are the owner" };
const MAIL = { queued: "Email queued for delivery.", not_configured: "Email is not configured, so nothing was sent.", not_requested: "No email was requested." };

export function ProvisionSuccess({ result, onView }: { result: ProvisionResponse; onView: () => void }) {
  const owner = result.ownerAccount;
  const address = `${window.location.origin}/institutions/${result.institution.id}/overview`;
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast.success("Copied"); }
    catch { toast.error("Copy it by hand: the browser blocked the clipboard."); }
  };
  return (
    <div className="space-y-3 text-sm" role="status">
      <h3 className="text-lg font-semibold text-[#0F172A]">{result.institution.name} is ready</h3>
      <p><span className="text-slate-500">Workspace address: </span><a className="break-all text-[#EA580C] underline" href={address}>{address}</a></p>
      <p><span className="text-slate-500">Owner: </span>{owner.name} · {owner.email}<br />{STATUS[owner.status]}. {MAIL[owner.emailStatus]}</p>
      {owner.temporaryPassword ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3">Temporary password (shown once): <code className="font-semibold">{owner.temporaryPassword}</code>
          <button type="button" className="ml-2 underline" onClick={() => void copy(owner.temporaryPassword!)}>Copy password</button></p>
      ) : null}
      <p className="text-slate-500">Set up: {result.seededItems.join(", ")}</p>
      <div className="flex flex-wrap gap-2">
        {owner.inviteUrl ? <Button type="button" variant="outline" onClick={() => void copy(owner.inviteUrl!)}>Copy setup link</Button> : null}
        <Button type="button" className="bg-[#EA580C] text-white hover:bg-[#C2410C]" onClick={onView}>View Institution</Button>
      </div>
    </div>
  );
}
