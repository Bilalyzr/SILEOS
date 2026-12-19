/** Tab 1 — Weekly Timetable */
import * as React from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { BookOpen, ChevronLeft, ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { TimetableSlot } from "./academics-types";
import {
  formatTimeRange,
  formatTimeHHMM,
  dayName,
  currentOrNextClass,
  attendancePillLabel,
} from "./academics-helpers";
import { DAYS } from "./academics-types";

function getButtonLabel(status: string): string {
  if (status === "PENDING") return "Mark";
  if (status === "SUBMITTED") return "Reopen";
  return "Locked";
}

interface TimetableTabProps {
  timetable: { data?: TimetableSlot[]; isLoading: boolean; isError: boolean; error: unknown; refetch: () => void };
  selectedSlot: TimetableSlot | null;
  onSelectSlot: (slot: TimetableSlot) => void;
}

export function TimetableTab({ timetable, selectedSlot, onSelectSlot }: TimetableTabProps) {
  const [viewDay, setViewDay] = useState<number>(() => {
    const d = new Date().getDay();
    return d === 0 ? 1 : d;
  });

  const currentOrNext = timetable.data ? currentOrNextClass(timetable.data) : null;

  const navDay = (delta: number) => {
    setViewDay((prev) => {
      const next = prev + delta;
      if (next < 1) return 6;
      if (next > 6) return 1;
      return next;
    });
  };

  const isToday = viewDay === (new Date().getDay() === 0 ? 1 : new Date().getDay());

  if (timetable.isLoading) return <div className="py-8 text-center text-ink-500">Loading timetable…</div>;
  if (timetable.isError) return <div className="py-8 text-center text-rose-600">Error loading timetable</div>;

  return (
    <div className="space-y-4">
      {/* Day Navigator */}
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={() => navDay(-1)}><ChevronLeft size={16} /></Button>
        <h3 className="text-lg font-semibold text-ink-900">
          {dayName(viewDay)} {isToday && <span className="ml-2 text-sm px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">Today</span>}
        </h3>
        <Button variant="outline" size="sm" onClick={() => navDay(1)}><ChevronRight size={16} /></Button>
      </div>

      {/* Today Quick View */}
      {isToday && currentOrNext && (
        <div className="rounded-xl bg-indigo-50 p-4 border border-indigo-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-indigo-100 flex items-center justify-center">
                <BookOpen size={20} className="text-indigo-600" />
              </div>
              <div>
                <p className="font-semibold text-ink-900">{currentOrNext.course_name}</p>
                <p className="text-sm text-ink-600">{currentOrNext.batch_name} · {currentOrNext.room_no || "No room"}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm text-ink-500">{formatTimeHHMM(currentOrNext.start_time)} – {formatTimeHHMM(currentOrNext.end_time)}</p>
              <Button size="sm" onClick={() => onSelectSlot(currentOrNext!)}>Mark Attendance →</Button>
            </div>
          </div>
        </div>
      )}

      {/* Weekly Grid */}
      <div className="overflow-x-auto rounded-xl border border-ink-900/10">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-limestone-50 text-left text-xs uppercase tracking-wider text-ink-400">
              <th className="p-3 w-24">Period</th>
              <th className="p-3">Time</th>
              <th className="p-3">Course</th>
              <th className="p-3">Batch</th>
              <th className="p-3">Room</th>
              <th className="p-3 w-32">Attendance</th>
              <th className="p-3 w-36">Action</th>
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day, idx) => {
              const dayIdx = idx + 1;
              const daySlots = timetable.data?.filter((s) => s.day_of_week === dayIdx) ?? [];
              const isViewDay = dayIdx === viewDay;
              if (daySlots.length === 0 && !isViewDay) return null;

              return (
                <React.Fragment key={day}>
                  <tr className={`border-t ${isViewDay ? "bg-indigo-50" : ""}`} style={{ borderTopColor: "#e4e7ec" }}>
                    <td className="p-3 font-semibold text-ink-700" colSpan={7}>
                      {day} {isViewDay && <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">Viewing</span>}
                    </td>
                  </tr>
                  {daySlots.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-4 text-center text-ink-400">No classes scheduled</td>
                    </tr>
                  ) : (
                    daySlots.map((slot) => (
                      <tr key={slot.id} className={`border-t transition hover:bg-limestone-50 ${slot.id === selectedSlot?.id ? "bg-indigo-50" : ""}`} style={{ borderTopColor: "#f1f3f5" }}>
                        <td className="p-3 font-mono text-ink-600">P{slot.period_no}</td>
                        <td className="p-3 text-ink-600">{formatTimeRange(slot.start_time, slot.end_time)}</td>
                        <td className="p-3 font-medium text-ink-900">{slot.course_name}</td>
                        <td className="p-3 text-ink-600">{slot.batch_name}</td>
                        <td className="p-3 text-ink-500">{slot.room_no || "—"}</td>
                        <td className="p-3">
                          <StatusBadge status={slot.attendance_status.toLowerCase()} label={attendancePillLabel(slot.attendance_status)} />
                        </td>
                        <td className="p-3">
                          <Button
                            size="sm"
                            variant={slot.attendance_status === "PENDING" ? "default" : "outline"}
                            disabled={slot.attendance_status === "LOCKED"}
                            onClick={() => onSelectSlot(slot)}
                          >
                            {getButtonLabel(slot.attendance_status)}
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}