import { api } from "./axios";
import type { ReportFormat } from "./report-format";

export type ScheduledReport = "aging" | "collection";
export type ScheduleFrequency = "weekly" | "monthly";

export interface ReportSchedule {
  id: number;
  report: ScheduledReport;
  report_label: string;
  frequency: ScheduleFrequency;
  /** "every Monday" or "on the 1st". */
  when: string;
  format: ReportFormat;
  recipients: { member_id: number; name: string; role: string }[];
  active: boolean;
  next_run_at: string | null;
  last_run_at: string | null;
  last_status: "" | "ok" | "partial" | "failed" | "paused";
  last_note: string;
}
export interface ScheduleList {
  schedules: ReportSchedule[];
  /** Members a report may go to: active owners, admins and finance staff with an email. */
  recipients: { member_id: number; name: string; role: string }[];
}

const base = (id: number) => `/institutions/${id}/report-schedules`;
export const reportSchedulesApi = {
  list: async (id: number) => (await api.get<ScheduleList>(base(id))).data,
  create: async (id: number, body: { report: ScheduledReport; frequency: ScheduleFrequency; format: ReportFormat; member_ids: number[] }) => (await api.post<ReportSchedule>(base(id), body)).data,
  setActive: async (id: number, scheduleId: number, active: boolean) => (await api.patch<ReportSchedule>(`${base(id)}/${scheduleId}`, { active })).data,
  sendNow: async (id: number, scheduleId: number) => (await api.post<ReportSchedule>(`${base(id)}/${scheduleId}/send-now`)).data,
  remove: async (id: number, scheduleId: number) => (await api.delete(`${base(id)}/${scheduleId}`)).data,
};
