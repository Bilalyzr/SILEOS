/** Create Maintenance Ticket modal (T4 tab 2): vehicle, type, title, vendor,
 * estimated cost and scheduled date. Vehicle grounding happens on IN_GARAGE. */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { transportService, type TicketType, type TransportVehicle } from "@/services/transportService";
import { todayIso } from "../trip-helpers";

const TYPES: TicketType[] = ["PREVENTIVE_SERVICE", "BREAKDOWN_REPAIR", "TYRE_BATTERY", "INSPECTION"];

export function TicketCreateModal({
  iid,
  vehicles,
  open,
  onClose,
  onCreated,
}: {
  iid: number;
  vehicles: TransportVehicle[];
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [vehicleId, setVehicleId] = useState("");
  const [ticketType, setTicketType] = useState<TicketType>("PREVENTIVE_SERVICE");
  const [title, setTitle] = useState("");
  const [vendor, setVendor] = useState("");
  const [cost, setCost] = useState("");
  const [scheduled, setScheduled] = useState(todayIso());
  const [pending, setPending] = useState(false);

  if (!open) return null;

  const submit = async () => {
    if (!vehicleId || !title.trim()) {
      toast.error("Pick a vehicle and give the ticket a title");
      return;
    }
    setPending(true);
    try {
      await transportService.createTicket(iid, {
        vehicle_id: Number(vehicleId),
        ticket_type: ticketType,
        title: title.trim(),
        vendor_name: vendor,
        estimated_cost: cost ? Number(cost) : undefined,
        scheduled_date: scheduled || undefined,
      });
      toast.success("Ticket created");
      onCreated();
      onClose();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not create");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" role="dialog" aria-modal>
      <div className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: "1px solid #e4e7ec" }}>
        <h3 className="text-base font-semibold text-ink-strong">Create maintenance ticket</h3>
        <div className="mt-4 space-y-3">
          <Field label="Vehicle">
            <select
              value={vehicleId}
              aria-label="Vehicle"
              className="w-full rounded-lg px-3 py-2 text-sm"
              style={{ border: "1px solid #e4e7ec" }}
              onChange={(e) => setVehicleId(e.target.value)}
            >
              <option value="">— pick a vehicle —</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.reg_number} · {v.vehicle_type.replace("_", " ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Type">
            <select
              value={ticketType}
              aria-label="Ticket type"
              className="w-full rounded-lg px-3 py-2 text-sm"
              style={{ border: "1px solid #e4e7ec" }}
              onChange={(e) => setTicketType(e.target.value as TicketType)}
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="40,000 km service" />
          </Field>
          <Field label="Vendor">
            <Input value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Sri Travels Workshop" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Estimated cost (₹)">
              <Input type="number" value={cost} onChange={(e) => setCost(e.target.value)} />
            </Field>
            <Field label="Scheduled date">
              <Input type="date" value={scheduled} onChange={(e) => setScheduled(e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" disabled={pending} onClick={() => void submit()}>
            {pending ? "Creating…" : "Create ticket"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-ink-600">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}
