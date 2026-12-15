/** Ticket detail drawer (T4 tab 2): status workflow with the garage warning —
 * moving to IN_GARAGE confirms the vehicle flips to Under Maintenance and
 * names the affected routes; completing requires the actual cost. */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { transportService, type MaintenanceTicket, type TicketStatus, type TransportRouteDetail } from "@/services/transportService";
import { todayIso } from "../trip-helpers";

const TONE: Record<string, string> = { OPEN: "pending", IN_GARAGE: "rejected", COMPLETED: "approved" };

export function TicketDrawer({
  iid,
  ticket,
  routes,
  onClose,
  onUpdated,
}: {
  iid: number;
  ticket: MaintenanceTicket | null;
  routes: TransportRouteDetail[];
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [confirmGarage, setConfirmGarage] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [actualCost, setActualCost] = useState("");
  const [pending, setPending] = useState(false);

  if (!ticket) return null;
  const affectedRoutes = routes.filter((r) => r.assigned_vehicle_id === ticket.vehicle_id && r.route_status === "ACTIVE");

  const setStatus = async (status: TicketStatus, extra: Record<string, unknown> = {}) => {
    setPending(true);
    try {
      const res = await transportService.updateTicket(iid, ticket.id, { status, ...extra });
      if (status === "IN_GARAGE") {
        toast.success("Vehicle is now Under Maintenance — affected routes flagged for a substitute");
      } else {
        toast.success(`Vehicle restored to ${res.vehicle_status ?? "ACTIVE"}`);
      }
      onUpdated();
      onClose();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not update");
    } finally {
      setPending(false);
      setConfirmGarage(false);
      setCompleting(false);
    }
  };

  return (
    <DetailDrawer
      open
      title={`Ticket — ${ticket.title}`}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {ticket.status === "OPEN" ? (
            <Button variant="outline" size="sm" onClick={() => setConfirmGarage(true)}>
              Move to garage
            </Button>
          ) : null}
          {ticket.status === "IN_GARAGE" ? (
            <Button size="sm" onClick={() => setCompleting(true)}>
              Complete repair
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <StatusBadge status={TONE[ticket.status] ?? "neutral"} label={ticket.status.replace("_", " ")} />
          <span className="text-xs text-ink-500">{ticket.reg_number}</span>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Spec label="Type" value={ticket.ticket_type.replace(/_/g, " ")} />
          <Spec label="Vendor" value={ticket.vendor_name || "—"} />
          <Spec label="Estimated cost" value={ticket.estimated_cost != null ? `₹${ticket.estimated_cost.toLocaleString("en-IN")}` : "—"} />
          <Spec label="Actual cost" value={ticket.actual_cost != null ? `₹${ticket.actual_cost.toLocaleString("en-IN")}` : "—"} />
          <Spec label="Scheduled" value={ticket.scheduled_date ?? "—"} />
          <Spec label="Completed" value={ticket.completed_date ?? "—"} />
        </dl>
        {ticket.status === "IN_GARAGE" ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            This vehicle is currently <strong>Under Maintenance</strong>. Routes flagged for a substitute:{" "}
            {affectedRoutes.length > 0 ? affectedRoutes.map((r) => r.route_code || r.name).join(", ") : "none on active routes"}.
          </div>
        ) : null}

        <ConfirmModal
          open={confirmGarage}
          title="Move ticket to garage?"
          message={`"${ticket.title}" on ${ticket.reg_number} entering the garage switches the vehicle to UNDER_MAINTENANCE automatically${
            affectedRoutes.length > 0 ? ` and flags ${affectedRoutes.map((r) => r.route_code || r.name).join(", ")} for a substitute bus` : ""
          }.`}
          confirmLabel="Ground the vehicle"
          danger
          pending={pending}
          onConfirm={() => void setStatus("IN_GARAGE")}
          onCancel={() => setConfirmGarage(false)}
        />

        <ConfirmModal
          open={completing}
          title="Complete repair"
          message={
            <span>
              Actual repair cost (₹):
              <Input
                className="mt-2"
                type="number"
                value={actualCost}
                onChange={(e) => setActualCost(e.target.value)}
                aria-label="Actual repair cost"
              />
              <span className="mt-2 block text-xs text-ink-500">
                Completing restores the vehicle to ACTIVE when no other tickets are in the garage.
              </span>
            </span>
          }
          confirmLabel="Complete repair"
          pending={pending}
          onConfirm={() => void setStatus("COMPLETED", { actual_cost: actualCost ? Number(actualCost) : null, completed_date: todayIso() })}
          onCancel={() => setCompleting(false)}
        />
      </div>
    </DetailDrawer>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-400">{label}</dt>
      <dd className="font-medium text-ink-strong">{value}</dd>
    </div>
  );
}
