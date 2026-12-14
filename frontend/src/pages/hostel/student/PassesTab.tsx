import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { hostelApi, type HostelPass } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { CampusOsError, CampusOsLoading, formatDate, formatTime } from "@/components/institutions/CampusOsPrimitives";
import { KIND_LABEL } from "../pass-helpers";
import { PassSlipModal } from "../components/PassSlipModal";
import { PassStatusBadge } from "../components/PassStatusBadge";
import { PassTracker } from "./PassTracker";
import { RequestPassModal } from "./RequestPassModal";
import { hasSlip } from "./student-helpers";

const when = (iso: string) => `${formatDate(iso)} ${formatTime(iso)}`;

export function PassesTab({ iid }: { iid: number }) {
  const q = useQuery({ queryKey: ["hostel", "my-passes", iid], queryFn: () => hostelApi.passes(iid) });
  const [asking, setAsking] = useState(false);
  const [slip, setSlip] = useState<HostelPass | null>(null);
  const rows = q.data ?? [];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink-900">My gate passes</h2>
        <PermissionGate permission="hostel.gatepass.request"><Button onClick={() => setAsking(true)}>Request gate pass</Button></PermissionGate>
      </div>
      {q.isLoading && <CampusOsLoading label="Loading your passes" />}
      {q.isError && <CampusOsError message="Your passes could not be loaded." retry={() => void q.refetch()} />}
      {!q.isLoading && !q.isError && rows.length === 0 && <p className="rounded-xl border border-dashed border-ink-900/20 p-6 text-center text-sm text-ink-700">You have not asked for a pass yet.</p>}
      <ul className="space-y-3">
        {rows.map((p) => (
          <li key={p.id} className="space-y-2 rounded-xl border border-ink-900/10 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-ink-900">{KIND_LABEL[p.kind]}{p.destination ? ` · ${p.destination}` : ""}</p>
              <PassStatusBadge pass={p} />
            </div>
            <p className="text-sm text-ink-700">{when(p.leaves_at)} to {when(p.returns_at)}</p>
            {p.decision_note && <p className="text-sm text-ink-700">Warden: {p.decision_note}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PassTracker pass={p} />
              {hasSlip(p) && <Button size="sm" variant="outline" onClick={() => setSlip(p)}>Show pass</Button>}
            </div>
          </li>
        ))}
      </ul>
      <RequestPassModal iid={iid} open={asking} onClose={() => setAsking(false)} onSent={() => { setAsking(false); void q.refetch(); }} />
      <PassSlipModal iid={iid} pass={slip} onClose={() => setSlip(null)} />
    </div>
  );
}
