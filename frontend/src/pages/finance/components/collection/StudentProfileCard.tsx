/** Compact student profile card (F2 Tab 1): identity + cross-module clearance
 * badge + concession totals from open invoices, beside the fee desk. */
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Phone, Mail, CreditCard } from "lucide-react";
import { financeService, type StudentSearchRow, type StudentInvoice } from "@/services/financeService";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatInr } from "../finance-helpers";

export function StudentProfileCard({
  iid,
  student,
  invoices,
}: {
  iid: number;
  student: StudentSearchRow;
  invoices: StudentInvoice[];
}) {
  const clearance = useQuery({
    queryKey: ["finance-clearance", iid, student.member_id],
    queryFn: () => financeService.studentClearance(iid, student.member_id),
  });
  const concession = invoices.reduce((sum, i) => sum + (i.concession_amount ?? 0), 0);
  const badge = clearance.data;

  return (
    <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Collecting from</p>
          <h3 className="text-lg font-semibold text-ink-strong">{student.full_name}</h3>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
            {student.admission_number ? (
              <span className="inline-flex items-center gap-1"><CreditCard size={12} /> Adm {student.admission_number}</span>
            ) : null}
            {student.phone ? <span className="inline-flex items-center gap-1"><Phone size={12} /> {student.phone}</span> : null}
            {student.email ? <span className="inline-flex items-center gap-1"><Mail size={12} /> {student.email}</span> : null}
            {student.department ? <span>{student.department}</span> : null}
          </div>
        </div>
        {badge ? (
          <div className="flex items-center gap-2" title="Cross-module clearance">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-700">
              <BadgeCheck size={14} className={badge.hostel_cleared ? "text-emerald-600" : "text-rose-600"} />
              Hostel {badge.hostel_cleared ? "clear" : "hold"}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-700">
              <BadgeCheck size={14} className={badge.exam_fee_cleared ? "text-emerald-600" : "text-rose-600"} />
              Exam {badge.exam_fee_cleared ? "clear" : "hold"}
            </span>
          </div>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <StatusBadge status={badge && badge.total_due > 0 ? "overdue" : "paid"} label={badge ? `Dues ${formatInr(badge.total_due)}` : "…"} />
        {concession > 0 ? <StatusBadge status="approved" label={`Concessions ${formatInr(concession)}`} /> : null}
        {badge && badge.transport_due > 0 ? (
          <StatusBadge status="pending" label={`Transport due ${formatInr(badge.transport_due)}`} />
        ) : null}
      </div>
    </div>
  );
}
