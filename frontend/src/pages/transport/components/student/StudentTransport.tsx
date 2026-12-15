/** Student Transport self-service (T5): digital bus pass, route & crew info,
 * live alerts, and the stop-change / cancellation request modal. Rendered in
 * /student/services for riders; non-riders see the apply-for-transport state. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { Bus, Phone, ShieldAlert } from "lucide-react";
import { transportService, type RiderRouteView } from "@/services/transportService";
import { api } from "@/api/axios";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { ApplyForHostel } from "@/pages/hostel/student/ApplyForHostel";

const FEE_TONE: Record<string, string> = { paid: "approved", due: "pending", overdue: "rejected" };

export function StudentTransport({ iid }: { iid: number }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ["student-transport", iid],
    queryFn: () => transportService.myRoute(iid),
  });

  if (me.isLoading) return <CampusOsLoading label="Loading your transport" />;
  if (me.isError || !me.data)
    return <p className="text-sm text-ink-500">Your transport details could not be loaded.</p>;

  const view: RiderRouteView = me.data;
  if (!view.allocated) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-ink-600">
          You don't have a bus allocation yet — apply for transport and the transport office will seat you on a route.
        </p>
        <ApplyForHostel iid={iid} onAllocated={() => void qc.invalidateQueries({ queryKey: ["student-transport", iid] })} />
      </div>
    );
  }

  const route = view.route;
  const pass = view.pass;
  const crew = route?.crew ?? {};

  return (
    <div className="space-y-4">
      {/* Bus pass card */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4" style={{ borderColor: "#e4e7ec", background: "#fff" }}>
        <div className="space-y-1.5 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">My bus pass</p>
          <p className="text-lg font-semibold tabular-nums text-ink-strong">{pass?.pass_number}</p>
          <p>
            <Bus size={14} className="mr-1 inline text-orange-500" />
            {route?.route_code} {route?.name} · stop <strong>{route?.stop}</strong>
          </p>
          <p className="text-ink-700">
            Pickup <strong className="tabular-nums">{route?.pickup_time || "—"}</strong> · Drop{" "}
            <strong className="tabular-nums">{route?.drop_time || "—"}</strong> · {pass?.shift} shift
          </p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-500">Transport fee</span>
            <StatusBadge
              status={FEE_TONE[(route as { fee_status?: string })?.fee_status ?? "due"] ?? "pending"}
              label={
                pass?.monthly_fee != null
                  ? `₹${pass.monthly_fee.toLocaleString("en-IN")}/mo${pass.fee_zone_name ? ` · ${pass.fee_zone_name}` : ""}`
                  : pass?.fee_zone_name ?? "—"
              }
            />
          </div>
        </div>
        <PassQr seed={pass?.pass_number ?? ""} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Stop timeline */}
        <section className="rounded-xl border p-4" style={{ borderColor: "#e4e7ec" }} aria-label="Route stops">
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-400">Route stops</h4>
          <ol className="space-y-1.5 text-sm">
            {(route as unknown as { stops?: { sequence: number; name: string; pickup_time: string }[] }).stops?.map((s) => (
              <li key={s.sequence} className="flex items-center justify-between">
                <span>
                  <span className="mr-2 tabular-nums text-ink-400">{s.sequence}.</span>
                  {s.name}
                </span>
                <span className="tabular-nums text-xs text-ink-500">{s.pickup_time || "—"}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Crew + alerts */}
        <div className="space-y-4">
          <section className="rounded-xl border p-4" style={{ borderColor: "#e4e7ec" }} aria-label="Crew contacts">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-400">Route crew</h4>
            {crew.driver ? (
              <p className="text-sm">
                Driver <strong>{crew.driver.name}</strong>{" "}
                <a className="ml-1 text-orange-600" href={`tel:${crew.driver.phone}`}>
                  <Phone size={12} className="inline" /> {crew.driver.phone}
                </a>
              </p>
            ) : (
              <p className="text-sm text-ink-500">Driver to be assigned.</p>
            )}
            {crew.attendant ? (
              <p className="mt-1 text-sm">
                Attendant <strong>{crew.attendant.name}</strong>{" "}
                <a className="ml-1 text-orange-600" href={`tel:${crew.attendant.phone}`}>
                  <Phone size={12} className="inline" /> {crew.attendant.phone}
                </a>
              </p>
            ) : null}
          </section>

          <section className="rounded-xl border p-4" style={{ borderColor: "#e4e7ec" }} aria-label="Live alerts">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-400">Live alerts</h4>
            {view.notices.length === 0 ? (
              <p className="text-sm text-ink-500">No delays on your route today.</p>
            ) : (
              view.notices.map((n, i) => (
                <p key={i} className="flex items-start gap-2 text-sm text-ink-700">
                  <ShieldAlert size={14} className="mt-0.5 shrink-0 text-red-600" />
                  {n.incident_type.replace("_", " ")} ({n.severity}) — {n.description}
                </p>
              ))
            )}
          </section>

          <RequestModal iid={iid} />
        </div>
      </div>
    </div>
  );
}

function PassQr({ seed }: { seed: string }) {
  let h = 2166136261;
  for (const ch of seed) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const cells: boolean[][] = [];
  for (let y = 0; y < 15; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < 15; x++) {
      h = Math.imul(h ^ (y * 15 + x + 1), 2654435761) >>> 0;
      row.push(((h >>> 7) & 1) === 1);
    }
    cells.push(row);
  }
  return (
    <div
      className="grid shrink-0 rounded-lg p-1.5"
      style={{ gridTemplateColumns: "repeat(15, 5px)", border: "1px solid #e4e7ec" }}
      role="img"
      aria-label={`Pass QR ${seed}`}
    >
      {cells.flatMap((row, y) =>
        row.map((on, x) => (
          <span key={`${x}-${y}`} style={{ width: 5, height: 5, background: on ? "#111827" : "transparent" }} />
        )),
      )}
    </div>
  );
}

function RequestModal({ iid }: { iid: number }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"stop_change" | "cancellation">("stop_change");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async () => {
    setPending(true);
    try {
      await api.post(`/institutions/${iid}/transport/my-route/requests`, {
        request_type: type,
        note,
      });
      toast.success("Request sent to the transport office");
      setOpen(false);
      setNote("");
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not send");
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Request stop change / cancellation
      </Button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" role="dialog" aria-modal>
          <div className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: "1px solid #e4e7ec" }}>
            <h3 className="text-base font-semibold text-ink-strong">Request to the transport office</h3>
            <div className="mt-4 space-y-3">
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Request</span>
                <select
                  value={type}
                  aria-label="Request type"
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{ border: "1px solid #e4e7ec" }}
                  onChange={(e) => setType(e.target.value as typeof type)}
                >
                  <option value="stop_change">Change my boarding stop</option>
                  <option value="cancellation">Cancel my transport</option>
                </select>
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Reason</span>
                <textarea
                  value={note}
                  aria-label="Reason"
                  rows={3}
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{ border: "1px solid #e4e7ec" }}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Tell the transport office why…"
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" disabled={pending} onClick={() => void submit()}>
                {pending ? "Sending…" : "Send request"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
