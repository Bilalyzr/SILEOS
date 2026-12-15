/** The resident's own hostel: room, gate passes, mess and complaints. A student with no bed sees the day-scholar state. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { hostelApi } from "@/api/campus-hostel";
import { CampusOsError, CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { ComplaintsTab } from "./ComplaintsTab";
import { ApplyForHostel } from "./ApplyForHostel";
import { MessTab } from "./MessTab";
import { PassesTab } from "./PassesTab";
import { RoomCard } from "./RoomCard";
import { AttendanceTab } from "./AttendanceTab";
import { STUDENT_TABS, type StudentTab } from "./student-helpers";

export function StudentHostel({ iid }: { iid: number }) {
  const [tab, setTab] = useState<StudentTab>("room");
  const me = useQuery({ queryKey: ["hostel", "me", iid], queryFn: () => hostelApi.me(iid) });
  if (me.isLoading) return <CampusOsLoading label="Loading your hostel" />;
  if (me.isError || !me.data) return <CampusOsError message="Your hostel details could not be loaded." retry={() => void me.refetch()} />;
  if (!me.data.resident) return <ApplyForHostel iid={iid} onAllocated={() => void me.refetch()} />;
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="My hostel" className="flex flex-wrap gap-1">
        {STUDENT_TABS.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === t.id ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-900/5"}`}>{t.label}</button>
        ))}
      </div>
      {tab === "room" && <RoomCard me={me.data} />}
      {tab === "passes" && <PassesTab iid={iid} />}
      {tab === "attendance" && <AttendanceTab iid={iid} />}
      {tab === "mess" && <MessTab iid={iid} />}
      {tab === "complaints" && <ComplaintsTab iid={iid} />}
    </div>
  );
}
