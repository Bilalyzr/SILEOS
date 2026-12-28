/** Route, stop, times, vehicle and crew, with the digital pass. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ParentChild, TransportView } from "@/types/parent";
import { BusPass } from "./BusPass";

function Crew({ role, name, phone }: { role: string; name?: string; phone?: string }) {
  return (
    <p>
      <span className="text-slate-500">{role}: </span>{name || "Not assigned"}
      {phone && <> · <a className="font-semibold text-[#EA580C] underline" href={`tel:${phone}`}>Call {phone}</a></>}
    </p>
  );
}

export function RouteCard({ child, data }: { child: ParentChild; data: TransportView }) {
  const [open, setOpen] = useState(false);
  const facts = [
    ["Route Code", data.pass?.route_code || "—"],
    ["Boarding Stop", data.stop?.name ?? "—"],
    ["Morning Pickup", data.stop?.pickup_time || "—"],
    ["Evening Drop", data.stop?.drop_time || "—"],
    ["Vehicle Reg No", data.route?.vehicle_number || "—"],
  ];
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
      <h3 className="font-semibold text-[#0F172A]">{data.route?.name}</h3>
      <dl className="mt-2 grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-5">
        {facts.map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
      </dl>
      <div className="mt-3 space-y-1">
        <Crew role="Driver" name={data.route?.driver_name} phone={data.route?.driver_phone} />
        <Crew role="Bus Attendant" name={data.pass?.attendant?.name} phone={data.pass?.attendant?.phone} />
      </div>
      <Button className="mt-3" variant="outline" onClick={() => setOpen(true)}>Digital Bus Pass</Button>
      <BusPass child={child} data={data} open={open} onClose={() => setOpen(false)} />
    </section>
  );
}
