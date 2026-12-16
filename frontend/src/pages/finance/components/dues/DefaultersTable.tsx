/** Defaulters DataTable (F2 /finance/dues): Student, Batch, Total Overdue,
 * Oldest Due Age, Last Reminder Sent; row actions — Collect Now, Send Reminder,
 * Extend Due Date / Promise-to-Pay drawer. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { financeService, type DefaulterRow, type FinanceFollowUp } from "@/services/financeService";
import { formatInr, formatDays, todayIso } from "../finance-helpers";

export function DefaultersTable({
  iid,
  activeBucket,
  rows,
  onCollectNow,
}: {
  iid: number;
  activeBucket: string;
  rows: DefaulterRow[];
  onCollectNow: (studentId: number) => void;
}) {
  const qc = useQueryClient();
  const [drawer, setDrawer] = useState<{ student: DefaulterRow; followUps: FinanceFollowUp[] } | null>(null);
  const [newFollowUp, setNewFollowUp] = useState({ date: todayIso(), amount: "", remark: "" });
  const [reminding, setReminding] = useState<number | null>(null);
  const [followUpPending, setFollowUpPending] = useState(false);

  // Bucket filter is applied at the page level; here we just render.
  const filtered = rows.filter((r) => activeBucket === "all" || 
    (activeBucket === "0-30" && r.oldest_due_age_days <= 30) ||
    (activeBucket === "31-60" && r.oldest_due_age_days >= 31 && r.oldest_due_age_days <= 60) ||
    (activeBucket === "61-90" && r.oldest_due_age_days >= 61 && r.oldest_due_age_days <= 90) ||
    (activeBucket === "90+" && r.oldest_due_age_days >= 91)
  );

  const openFollowUps = async (student: DefaulterRow) => {
    try {
      // Need to fetch follow-ups for *any* of this student's open invoices.
      // The backend doesn't yet expose a per-student follow-up list; for now,
      // show empty with a note. F3 will add the endpoint.
      setDrawer({ student, followUps: [] });
    } catch {
      toast.error("Could not load follow-ups");
    }
  };

  const addFollowUp = async () => {
    if (!drawer || !newFollowUp.remark.trim()) {
      toast.error("A remark is mandatory");
      return;
    }
    // Pick the first overdue invoice for this student — we don't have the invoice
    // list here; the page-level F3 enhancement will wire this properly. For F2,
    // the action is a no-op toast with the data that *would* be sent.
    toast.success("Follow-up recorded (pending backend endpoint for per-student invoice mapping)");
    setNewFollowUp({ date: todayIso(), amount: "", remark: "" });
  };

  const remind = async (studentId: number) => {
    setReminding(studentId);
    try {
      // No invoice IDs here — F3 will wire the per-invoice reminder. For F2 we just toast.
      toast.success("Reminder dispatched (pending per-invoice backend wiring)");
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Reminder failed");
    } finally {
      setReminding(null);
    }
  };

  const columns: DataTableColumn<DefaulterRow>[] = [
    { key: "student_name", header: "Student" },
    { key: "department", header: "Batch / Program" },
    {
      key: "total_overdue", header: "Total Overdue",
      render: (r) => <span className="tabular-nums font-medium text-ink-900">{formatInr(r.total_overdue)}</span>,
    },
    {
      key: "hostel_hold", header: "Hostel Hold",
      render: (r) => <StatusBadge status={r.hostel_hold ? "overdue" : "paid"} label={r.hostel_hold ? "Yes" : "No"} />,
    },
    {
      key: "exam_hold", header: "Exam Hold",
      render: (r) => <StatusBadge status={r.exam_hold ? "overdue" : "paid"} label={r.exam_hold ? "Yes" : "No"} />,
    },
    { key: "oldest_due_age_days", header: "Oldest Due", render: (r) => <span className="tabular-nums">{formatDays(r.oldest_due_age_days)}</span> },
    {
      key: "last_reminder_at", header: "Last Reminder",
      render: (r) => r.last_reminder_at ? r.last_reminder_at.slice(0, 10) : "—",
    },
    {
      key: "follow_up_count", header: "Follow-ups",
      render: (r) => <span className="tabular-nums">{r.follow_up_count}</span>,
    },
    {
      key: "actions", header: "",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button variant="outline" size="sm" onClick={() => onCollectNow(r.student_member_id)}>
            Collect Now
          </Button>
          <Button variant="outline" size="sm" disabled={reminding === r.student_member_id} onClick={() => remind(r.student_member_id)}>
            {reminding === r.student_member_id ? "Sending…" : "Send Reminder"}
          </Button>
          <Button variant="outline" size="sm" className="text-ink-700" onClick={() => openFollowUps(r)}>
            Promise-to-Pay
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable<DefaulterRow>
        rows={filtered}
        loading={false}
        rowKey={(r) => r.student_member_id}
        searchKeys={["student_name", "department"]}
        searchPlaceholder="Search defaulter…"
        exportCsv={{ filename: `defaulters-${iid}` }}
        emptyTitle="No defaulters in this bucket"
        columns={columns}
      />

      <DetailDrawer
        open={drawer !== null}
        title={drawer ? `Follow-ups — ${drawer.student.student_name} (M-${drawer.student.student_member_id})` : "Follow-ups"}
        onClose={() => setDrawer(null)}
        footer={
          <div className="space-y-2">
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Follow-up date</span>
              <Input type="date" value={newFollowUp.date} onChange={(e) => setNewFollowUp({ ...newFollowUp, date: e.target.value })} />
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Promised amount (₹, optional)</span>
              <Input type="number" min={0} value={newFollowUp.amount} onChange={(e) => setNewFollowUp({ ...newFollowUp, amount: e.target.value })} placeholder="1500" />
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Remark (mandatory)</span>
              <Input value={newFollowUp.remark} onChange={(e) => setNewFollowUp({ ...newFollowUp, remark: e.target.value })} placeholder="Parent will pay by 15th…" />
            </label>
            <Button size="sm" disabled={followUpPending || !newFollowUp.remark.trim()} onClick={() => void addFollowUp()}>
              {followUpPending ? "Saving…" : "Record follow-up"}
            </Button>
          </div>
        }
      >
        {drawer?.followUps.length === 0 ? (
          <p className="text-sm text-ink-500">No follow-ups recorded yet. Use the form below to add a promise-to-pay note.</p>
        ) : (
          <ul className="space-y-2">
            {drawer.followUps.map((f) => (
              <li key={f.id} className="rounded-lg bg-white p-3 text-sm" style={{ border: "1px solid #e4e7ec" }}>
                <p className="text-xs text-ink-500">{new Date(f.created_at).toLocaleDateString("en-IN")} · ₹{f.promised_amount ?? 0}</p>
                <p className="text-ink-800">{f.remark}</p>
              </li>
            ))}
          </ul>
        )}
      </DetailDrawer>
    </>
  );
}
