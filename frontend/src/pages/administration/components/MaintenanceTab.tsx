/** Turn maintenance mode on or off, behind a typed confirmation. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { Button } from "@/components/ui/button";
import { errorText, when } from "../people-access/shared";
import { CARD, FIELD } from "./ui";

export function MaintenanceTab() {
  const client = useQueryClient();
  const policy = useQuery({ queryKey: ["gov", "policy"], queryFn: governanceApi.securityPolicy });
  const [message, setMessage] = React.useState("");
  const [eta, setEta] = React.useState("");
  const [typed, setTyped] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const mode = policy.data?.maintenanceMode;
  if (policy.isError) return <p role="alert" className="text-sm text-red-600">The platform state could not be loaded.</p>;
  if (!mode) return <p className="text-sm text-ink-500">Checking the platform…</p>;
  const on = mode.enabled;
  const phrase = on ? "DISABLE MAINTENANCE" : "ENABLE MAINTENANCE";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    try {
      await governanceApi.setMaintenance({ enabled: !on, message: on ? "" : message.trim(), estimatedReturnAt: !on && eta ? new Date(eta).toISOString() : null,
        reason: on ? "Maintenance finished" : `Maintenance started: ${message.trim() || "no notice"}`.slice(0, 500) });
      await client.invalidateQueries({ queryKey: ["gov", "policy"] });
      setTyped("");
      toast.success(on ? "The platform is live" : "Maintenance mode is on");
    } catch (error) {
      toast.error(errorText(error, "Maintenance mode could not be changed."));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className={`rounded-xl border-2 p-5 ${on ? "border-amber-400 bg-amber-50" : "border-emerald-400 bg-emerald-50"}`}>
        <p className={`text-2xl font-bold ${on ? "text-amber-800" : "text-emerald-800"}`}>{on ? "MAINTENANCE MODE" : "LIVE"}</p>
        <p className="text-sm text-ink-700">{on ? `${mode.message || "No notice set."} Expected back: ${when(mode.estimatedReturnAt, "not stated")}.` : "Everyone can use Campus OS."}</p>
      </section>
      <form onSubmit={(e) => void submit(e)} className={`${CARD} space-y-3 text-sm`}>
        {on ? null : (
          <>
            <label className="block">Notice for students and staff<textarea maxLength={300} rows={2} className={FIELD} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
            <label className="block">Estimated return (optional)<input type="datetime-local" className={FIELD} value={eta} onChange={(e) => setEta(e.target.value)} /></label>
            <p className="text-ink-600">Super Admins keep full access. Everyone else sees the SILEOS maintenance page until you turn it off.</p>
          </>
        )}
        <label className="block">Type {phrase} to confirm<input className={FIELD} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
        <Button type="submit" disabled={pending || typed !== phrase} className={on ? undefined : "bg-amber-600 hover:bg-amber-700"}>{on ? "Go live" : "Turn on maintenance"}</Button>
      </form>
    </div>
  );
}
