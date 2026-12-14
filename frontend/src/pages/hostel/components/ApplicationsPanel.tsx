import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelApplication, type HostelBlock } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsError, CampusOsLoading, errorMessage, formatDate } from "@/components/institutions/CampusOsPrimitives";
import { ApproveApplicationModal } from "./ApproveApplicationModal";
import { RejectDialog } from "./RejectDialog";

/** Students asking for a bed. The warden approves into a room or rejects with a reason. */
export function ApplicationsPanel({ iid, blocks, onAllocated }: { iid: number; blocks: readonly HostelBlock[]; onAllocated: () => void }) {
  const q = useQuery({ queryKey: ["hostel", "applications", iid], queryFn: () => hostelApi.applications(iid) });
  const [approving, setApproving] = useState<HostelApplication | null>(null);
  const [rejecting, setRejecting] = useState<HostelApplication | null>(null);
  const [error, setError] = useState("");
  const reject = useMutation({
    mutationFn: (reason: string) => hostelApi.rejectApplication(iid, rejecting!.id, reason),
    onSuccess: () => { toast.success("Application rejected"); setRejecting(null); setError(""); void q.refetch(); },
    onError: (cause) => setError(errorMessage(cause, "It could not be rejected.")),
  });
  const rows = q.data ?? [];
  const waiting = rows.filter((a) => a.status === "pending");
  const done = rows.filter((a) => a.status !== "pending");
  if (q.isLoading) return <CampusOsLoading label="Loading applications" />;
  if (q.isError) return <CampusOsError message="Applications could not be loaded." retry={() => void q.refetch()} />;
  return (
    <div className="space-y-4">
      {waiting.length === 0 && <p className="rounded-xl border border-dashed border-ink-900/20 p-6 text-center text-sm text-ink-700">No applications are waiting.</p>}
      <ul className="space-y-3">
        {waiting.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-900/10 bg-white p-4">
            <div className="min-w-0">
              <p className="font-medium text-ink-900">{a.student_name ?? "Student"}</p>
              <p className="text-sm text-ink-700">{a.preferred_block_name ?? "Any block"} · {a.room_type} room · {a.created_at ? formatDate(a.created_at) : ""}</p>
              <p className="text-sm text-ink-700">&ldquo;{a.reason}&rdquo;</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setApproving(a)}>Approve</Button>
              <Button size="sm" variant="outline" onClick={() => setRejecting(a)}>Reject</Button>
            </div>
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <ul className="divide-y divide-ink-900/10 rounded-xl border border-ink-900/10 bg-white text-sm" aria-label="Decided applications">
          {done.slice(0, 15).map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
              <span>{a.student_name} · {a.preferred_block_name ?? "any block"}{a.decision_note ? ` · ${a.decision_note}` : ""}</span>
              <StatusBadge status={a.status === "withdrawn" ? "cancelled" : a.status} label={a.status === "withdrawn" ? "Withdrawn" : undefined} />
            </li>
          ))}
        </ul>
      )}
      {approving && <ApproveApplicationModal iid={iid} application={approving} blocks={blocks} onClose={() => setApproving(null)} onDone={() => { setApproving(null); void q.refetch(); onAllocated(); }} />}
      <RejectDialog open={!!rejecting} what="application" studentName={rejecting?.student_name ?? "student"} pending={reject.isPending} error={error} onSubmit={(reason) => reject.mutate(reason)} onClose={() => { setRejecting(null); setError(""); }} />
    </div>
  );
}
