/** Room, curfew, warden contact and this week's mess menu. */
import type { HostelView } from "@/types/parent";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function RoomCard({ data }: { data: HostelView }) {
  const room = data.allocation;
  const warden = data.details?.warden;
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
        <h3 className="font-semibold text-[#0F172A]">Room</h3>
        <p>{room?.block_name ?? "Block not set"} · Room {room?.room_number ?? "—"}{room?.bed_code ? ` · Bed ${room.bed_code}` : ""}</p>
        <p className="tabular-nums">Curfew {data.details?.curfew_time || "not set"}</p>
        <h3 className="mt-3 font-semibold text-[#0F172A]">Warden</h3>
        {warden ? (
          <p>{warden.name}{warden.phone && <> · <a className="underline" href={`tel:${warden.phone}`}>Call {warden.phone}</a></>}{warden.email && <> · <a className="underline" href={`mailto:${warden.email}`}>Email</a></>}</p>
        ) : (
          <p className="text-slate-500">No warden assigned.</p>
        )}
      </section>
      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
        <h3 className="text-sm font-semibold text-[#0F172A]">Weekly mess menu</h3>
        <table className="mt-2 w-full text-left text-xs text-slate-700">
          <thead className="text-slate-500"><tr>{["Day", "Breakfast", "Lunch", "Snacks", "Dinner"].map((h) => <th key={h} className="py-1 pr-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {(data.mess?.menu ?? []).map((m) => (
              <tr key={m.day_of_week} className="border-t border-slate-100">
                <th className="py-1 pr-3 font-medium">{DAYS[m.day_of_week]}</th>
                {[m.breakfast, m.lunch, m.snacks, m.dinner].map((v, i) => <td key={i} className="py-1 pr-3">{v || "—"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
