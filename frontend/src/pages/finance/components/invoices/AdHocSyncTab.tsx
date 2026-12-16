/** Ad-Hoc & Cross-Module Sync Queue (Tab 3 of /finance/invoices):
 * - "Create Single Invoice" modal for fines, exam re-eval, cert fees, custom
 * - Synced feed showing auto-generated invoices from Admissions/Hostel/Transport
 * with source badges. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { financeService, type StudentInvoice, type SyncLogRow, type StudentSearchRow } from "@/services/financeService";
import { formatInr, SOURCE_MODULE_LABEL, SYNC_STATUS_TONE, formatSyncStatus } from "../finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";

export function AdHocSyncTab({ iid, onCreated }: { iid: number; onCreated: () => void }) {
  const [mode, setMode] = useState<"create" | "sync">("sync");
  const [student, setStudent] = useState<StudentSearchRow | null>(null);
  const [academicYear, setAcademicYear] = useState("");
  const [termLabel, setTermLabel] = useState("Ad-hoc");
  const [lineItems, setLineItems] = useState<{ description: string; amount: number }[]>([{ description: "", amount: 0 }]);
  const [dueDate, setDueDate] = useState("");
  const [sourceModule, setSourceModule] = useState<"MANUAL" | "ADMISSIONS" | "HOSTEL" | "TRANSPORT" | "EXAMS">("MANUAL");
  const [pending, setPending] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const qc = useQueryClient();

  const syncLogs = useQuery({
    queryKey: ["finance-sync-logs", iid, refreshKey],
    queryFn: () => financeService.syncLogList(iid, { limit: 200 }),
  });

  const years = useQuery({
    queryKey: ["finance-years", iid],
    queryFn: async () => {
      const structures = await financeService.structures(iid);
      return Array.from(new Set(structures.map((s) => s.academic_year))).sort().reverse();
    },
  });

  const addLine = () => setLineItems([...lineItems, { description: "", amount: 0 }]);
  const removeLine = (idx: number) => setLineItems(lineItems.filter((_, i) => i !== idx));
  const updateLine = (idx: number, field: "description" | "amount", value: string | number) =>
    setLineItems(lineItems.map((li, i) => (i === idx ? { ...li, [field]: value } : li)));

  const submitAdhoc = async () => {
    if (lineItems.some((li) => !li.description.trim() || li.amount <= 0)) {
      toast.error("All line items need a description and amount > 0");
      return;
    }
    if (!student) {
      toast.error("Select a student");
      return;
    }
    if (!dueDate) {
      toast.error("Pick a due date");
      return;
    }
    setPending(true);
    try {
      await financeService.createAdhocInvoice(iid, {
        student_member_id: student.member_id,
        academic_year: academicYear,
        term_label: termLabel,
        line_items: lineItems,
        due_date: dueDate,
        source_module: sourceModule,
      });
      toast.success("Ad-hoc invoice created");
      setLineItems([{ description: "", amount: 0 }]);
      setStudent(null);
      setRefreshKey((k) => k + 1);
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Creation failed");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Ad-hoc sub-tabs">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "create"}
          className={`rounded-pill px-4 py-1.5 text-sm font-medium transition ${
            mode === "create" ? "bg-ink-900 text-white" : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"
          }`}
          onClick={() => setMode("create")}
        >
          Create Single Invoice
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "sync"}
          className={`rounded-pill px-4 py-1.5 text-sm font-medium transition ${
            mode === "sync" ? "bg-ink-900 text-white" : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"
          }`}
          onClick={() => setMode("sync")}
        >
          Sync Queue
        </button>
      </div>

      {mode === "create" ? (
        <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
          <h3 className="text-sm font-semibold text-ink-strong">Create Ad-Hoc Invoice</h3>
          <p className="mt-1 text-xs text-ink-500">
            For fines, exam re-evaluation, certificate fees, or any custom charge.
          </p>
          <div className="mt-4 space-y-3">
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Student</span>
              <StudentPicker iid={iid} value={student} onChange={setStudent} />
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Academic Year</span>
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
              >
                <option value="">— Select year —</option>
                {(years.data ?? []).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Term Label</span>
              <Input value={termLabel} onChange={(e) => setTermLabel(e.target.value)} placeholder="Fine / Re-eval / Certificate" />
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Source Module</span>
              <select
                value={sourceModule}
                onChange={(e) => setSourceModule(e.target.value as typeof sourceModule)}
                className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
              >
                <option value="MANUAL">Manual</option>
                <option value="ADMISSIONS">Admissions</option>
                <option value="HOSTEL">Hostel</option>
                <option value="TRANSPORT">Transport</option>
                <option value="EXAMS">Exams</option>
              </select>
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Due Date</span>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} min={new Date().toISOString().slice(0, 10)} />
            </label>
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs font-medium text-ink-700">Line Items</span>
                <Button variant="outline" size="sm" onClick={addLine}>+ Add Item</Button>
              </div>
              {lineItems.map((li, idx) => (
                <div key={idx} className="flex gap-2">
                  <Input
                    value={li.description}
                    onChange={(e) => updateLine(idx, "description", e.target.value)}
                    placeholder="Description"
                    className="flex-1"
                  />
                  <Input
                    type="number"
                    value={li.amount}
                    onChange={(e) => updateLine(idx, "amount", Number(e.target.value) || 0)}
                    placeholder="Amount"
                    className="w-28 text-right tabular-nums"
                  />
                  {lineItems.length > 1 ? (
                    <Button variant="ghost" size="sm" className="text-rose-600" onClick={() => removeLine(idx)}>Remove</Button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <Button size="sm" disabled={pending || !student || lineItems.some((li) => !li.description.trim() || li.amount <= 0)} onClick={() => void submitAdhoc()}>
              {pending ? "Creating…" : "Create Invoice"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
          <h3 className="text-sm font-semibold text-ink-strong">Cross-Module Sync Queue</h3>
          <p className="mt-1 text-xs text-ink-500">
            Auto-generated invoices from Admissions, Hostel, Transport, and Exams modules.
          </p>
          {syncLogs.isLoading ? (
            <CampusOsLoading label="Loading sync queue…" />
          ) : (
            <DataTable<SyncLogRow>
              rows={syncLogs.data ?? []}
              loading={false}
              rowKey={(r) => r.id}
              searchKeys={["source_ref", "source_module"]}
              searchPlaceholder="Search source ref…"
              filters={[
                {
                  key: "source_module", label: "Source",
                  options: ["ADMISSIONS", "HOSTEL", "TRANSPORT", "EXAMS", "MANUAL"].map((v) => ({ label: v, value: v })),
                  predicate: (row, value) => row.source_module === value,
                },
                {
                  key: "status", label: "Status",
                  options: ["PENDING", "GENERATED", "FAILED", "SKIPPED_DUPLICATE"].map((v) => ({ label: formatSyncStatus(v), value: v })),
                  predicate: (row, value) => row.status === value,
                },
              ]}
              exportCsv={{ filename: `sync-queue-${iid}` }}
              emptyTitle="No sync logs"
              columns={[
                { key: "source_module", header: "Source", render: (r) => (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-limestone-100 text-ink-700">
                    {SOURCE_MODULE_LABEL[r.source_module] ?? r.source_module}
                  </span>
                ) },
                { key: "source_ref", header: "Source Ref" },
                { key: "student_member_id", header: "Student", render: (r) => `M-${r.student_member_id}` },
                { key: "invoice_id", header: "Invoice", render: (r) => r.invoice_id ? `#${r.invoice_id}` : "—" },
                {
                  key: "status", header: "Status",
                  render: (r) => <StatusBadge status={SYNC_STATUS_TONE[r.status].toLowerCase()} label={formatSyncStatus(r.status)} />,
                },
                { key: "error", header: "Error", render: (r) => r.error || "—" },
                { key: "created_at", header: "Created", render: (r) => r.created_at ? r.created_at.slice(0, 16) : "—" },
              ] as DataTableColumn<SyncLogRow>[]}
            />
          )}
        </div>
      )}
    </div>
  );
}

function StudentPicker({ iid, value, onChange }: { iid: number; value: StudentSearchRow | null; onChange: (s: StudentSearchRow | null) => void }) {
  // Simple inline search - in production this would use the shared StudentSearchBar
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);

  // For brevity, just show the selected student or a button to open search
  if (value) {
    return (
      <div className="flex items-center justify-between rounded-lg px-3 py-2" style={{ border: "1px solid #e4e7ec" }}>
        <span className="text-sm font-medium text-ink-800">{value.full_name} (M-{value.member_id})</span>
        <Button variant="ghost" size="sm" onClick={() => onChange(null)}>Change</Button>
      </div>
    );
  }
  return (
    <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Search Student</Button>
  );
}

import { useState } from "react";