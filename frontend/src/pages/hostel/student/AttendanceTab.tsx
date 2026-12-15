/** The resident's own roll-call history (Excel hostel matrix: camp_student →
 * "View Own Attendance"). Reads GET /hostel/roll-calls/me, which narrows to
 * the signed-in student's entries only. */
import { useQuery } from "@tanstack/react-query";
import { hostelApi } from "@/api/campus-hostel";
import { CampusOsError, CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";

interface Entry {
  call_id: number;
  call_date: string;
  session_type: string;
  block_name: string;
  status: string;
  remarks: string;
}

const TONE: Record<string, string> = {
  present: "approved",
  absent: "rejected",
  late: "pending",
  sick: "neutral",
};

export function AttendanceTab({ iid }: { iid: number }) {
  const query = useQuery({
    queryKey: ["hostel", "roll-calls", "me", iid],
    queryFn: () => hostelApi.myRollCalls(iid),
  });
  if (query.isLoading) return <CampusOsLoading label="Loading your attendance" />;
  if (query.isError || !query.data)
    return <CampusOsError message="Your hostel attendance could not be loaded." retry={() => void query.refetch()} />;

  const rows = query.data.entries;
  const summary = query.data.summary;

  const columns: DataTableColumn<Entry>[] = [
    { key: "call_date", header: "Date" },
    { key: "session_type", header: "Session" },
    { key: "block_name", header: "Block" },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={TONE[r.status] ?? "neutral"} label={r.status} /> },
    { key: "remarks", header: "Remarks" },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-4 text-sm text-ink-700">
        <span>
          Present <strong className="tabular-nums text-ink-strong">{summary.present}</strong>
        </span>
        <span>
          Absent <strong className="tabular-nums text-ink-strong">{summary.absent}</strong>
        </span>
        <span>
          Late <strong className="tabular-nums text-ink-strong">{summary.late}</strong>
        </span>
        <span>
          Sessions <strong className="tabular-nums text-ink-strong">{summary.total}</strong>
        </span>
      </div>
      <DataTable<Entry>
        rows={rows}
        rowKey={(r) => `${r.call_id}`}
        searchKeys={["session_type", "block_name"]}
        searchPlaceholder="Search session…"
        exportCsv={{ filename: `my-hostel-attendance-${iid}` }}
        emptyTitle="No roll calls yet"
        emptyDescription="Your hostel attendance will appear here once your block runs its first roll call."
        columns={columns}
      />
    </div>
  );
}
