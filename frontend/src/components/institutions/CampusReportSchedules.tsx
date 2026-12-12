import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reportSchedulesApi, type ScheduleFrequency, type ScheduledReport } from "@/api/campus-report-schedules";
import type { ReportFormat } from "@/api/report-format";
import { CampusOsError, CampusOsLoading, CampusOsPanel } from "./CampusOsPrimitives";

const REPORTS: { value: ScheduledReport; label: string }[] = [
  { value: "aging", label: "Outstanding fees by age" },
  { value: "collection", label: "Fees collected" },
];
const WHEN: Record<ScheduleFrequency, string> = { weekly: "Every Monday, 7:00 am", monthly: "On the 1st, 7:00 am" };
const FORMATS: { value: ReportFormat; label: string }[] = [
  { value: "xlsx", label: "Excel" },
  { value: "pdf", label: "PDF" },
  { value: "csv", label: "CSV" },
];
const STATUS: Record<string, string> = { ok: "Sent", partial: "Partly sent", failed: "Not sent", paused: "Paused" };

function message(error: unknown) {
  return (error as { response?: { data?: { detail?: string } } } | null)?.response?.data?.detail ?? "That did not work. Try again.";
}

/** Owners and admins: mail a fee report to named finance members on a timer. */
export function CampusReportSchedules({ institutionId }: { institutionId: number }) {
  const client = useQueryClient();
  const key = ["campus-report-schedules", institutionId];
  const list = useQuery({ queryKey: key, queryFn: () => reportSchedulesApi.list(institutionId) });
  const [report, setReport] = useState<ScheduledReport>("aging");
  const [frequency, setFrequency] = useState<ScheduleFrequency>("weekly");
  const [format, setFormat] = useState<ReportFormat>("xlsx");
  const [picked, setPicked] = useState<number[]>([]);
  const refresh = () => void client.invalidateQueries({ queryKey: key });
  const create = useMutation({
    mutationFn: () => reportSchedulesApi.create(institutionId, { report, frequency, format, member_ids: picked }),
    onSuccess: () => {
      setPicked([]);
      refresh();
    },
  });
  const toggle = useMutation({ mutationFn: (v: { id: number; active: boolean }) => reportSchedulesApi.setActive(institutionId, v.id, v.active), onSuccess: refresh });
  const test = useMutation({ mutationFn: (id: number) => reportSchedulesApi.sendNow(institutionId, id), onSettled: refresh });
  const remove = useMutation({ mutationFn: (id: number) => reportSchedulesApi.remove(institutionId, id), onSuccess: refresh });
  const data = list.data;
  const error = create.error ?? toggle.error ?? test.error ?? remove.error;
  return (
    <CampusOsPanel title="Scheduled reports">
      <p className="campus-muted">Mail a fee report to campus members on a timer. It can go only to active owners, admins and finance staff, one message each. Access is checked again every time it is sent.</p>
      {list.isLoading && <CampusOsLoading label="Loading scheduled reports" />}
      {list.isError && <CampusOsError message="Scheduled reports couldn’t be loaded." retry={() => void list.refetch()} />}
      {data && (
        <>
          {!data.schedules.length && <p className="campus-muted">Nothing is scheduled yet.</p>}
          <ul className="campus-schedule-list">
            {data.schedules.map((s) => (
              <li key={s.id} data-active={s.active}>
                <div>
                  <strong>{s.report_label}</strong> · {WHEN[s.frequency]} · {s.format.toUpperCase()}
                  <p className="campus-muted">To {s.recipients.length ? s.recipients.map((r) => r.name).join(", ") : "nobody who can still receive it"}</p>
                  {s.last_status && (
                    <p className="campus-muted" data-status={s.last_status}>
                      {STATUS[s.last_status]}: {s.last_note}
                    </p>
                  )}
                </div>
                <div className="campus-actions">
                  <Button size="sm" variant="outline" loading={test.isPending && test.variables === s.id} onClick={() => test.mutate(s.id)}>
                    Send now
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => toggle.mutate({ id: s.id, active: !s.active })}>
                    {s.active ? "Pause" : "Resume"}
                  </Button>
                  <Button size="sm" variant="outline" aria-label={`Delete ${s.report_label} schedule`} onClick={() => remove.mutate(s.id)}>
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <form
            className="campus-schedule-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (picked.length) create.mutate();
            }}
          >
            <label className="campus-filter-field">
              <span>Report</span>
              <select className="campus-select" aria-label="Report" value={report} onChange={(e) => setReport(e.target.value as ScheduledReport)}>
                {REPORTS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </label>
            <label className="campus-filter-field">
              <span>Send</span>
              <select className="campus-select" aria-label="Send" value={frequency} onChange={(e) => setFrequency(e.target.value as ScheduleFrequency)}>
                {Object.entries(WHEN).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="campus-filter-field">
              <span>Format</span>
              <select className="campus-select" aria-label="Format" value={format} onChange={(e) => setFormat(e.target.value as ReportFormat)}>
                {FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </label>
            <fieldset className="campus-schedule-people">
              <legend>Send to (up to 5)</legend>
              {data.recipients.map((r) => (
                <label key={r.member_id}>
                  <input
                    type="checkbox"
                    checked={picked.includes(r.member_id)}
                    disabled={!picked.includes(r.member_id) && picked.length >= 5}
                    onChange={(e) => setPicked((cur) => (e.target.checked ? [...cur, r.member_id] : cur.filter((id) => id !== r.member_id)))}
                  />{" "}
                  {r.name} <em>({r.role})</em>
                </label>
              ))}
            </fieldset>
            <Button type="submit" size="sm" leftIcon={<Mail size={14} />} disabled={!picked.length} loading={create.isPending}>
              Schedule
            </Button>
          </form>
          {error && <p role="alert" className="campus-error">{message(error)}</p>}
        </>
      )}
    </CampusOsPanel>
  );
}
