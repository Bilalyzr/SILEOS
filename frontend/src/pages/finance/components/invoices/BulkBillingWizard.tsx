/** Bulk Term Billing Wizard (Tab 2 of /finance/invoices): select academic
 * year, program/batch, fee structure, installment, due date → preview
 * (student count, scholarships, duplicates, total) → generate. */
import { useState, useMemo } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { financeService, type FeeStructure, type BulkBillingPreviewResponse } from "@/services/financeService";
import { formatInr } from "../finance-helpers";

export function BulkBillingWizard({
  iid,
  structures,
  onGenerated,
}: {
  iid: number;
  structures: FeeStructure[];
  onGenerated: () => void;
}) {
  const [step, setStep] = useState<"config" | "preview">("config");
  const [academicYear, setAcademicYear] = useState("");
  const [structureId, setStructureId] = useState<number | null>(null);
  const [termLabel, setTermLabel] = useState("");
  const [installmentLabel, setInstallmentLabel] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [preview, setPreview] = useState<BulkBillingPreviewResponse | null>(null);
  const [pending, setPending] = useState(false);

  const filteredStructures = useMemo(
    () => structures.filter((s) => s.academic_year === academicYear),
    [structures, academicYear]
  );

  const years = Array.from(new Set(structures.map((s) => s.academic_year))).sort().reverse();

  const runPreview = async () => {
    if (!structureId || !termLabel || !installmentLabel || !dueDate) {
      toast.error("Fill all fields");
      return;
    }
    setPending(true);
    try {
      const res = await financeService.bulkBillingPreview(iid, {
        academic_year: academicYear,
        fee_structure_id: structureId,
        term_label: termLabel,
        installment_label: installmentLabel,
        due_date: dueDate,
      });
      setPreview(res);
      setStep("preview");
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Preview failed");
    } finally {
      setPending(false);
    }
  };

  const runGenerate = async () => {
    if (!preview || !structureId) return;
    setPending(true);
    try {
      const res = await financeService.bulkBillingGenerate(iid, {
        academic_year: academicYear,
        fee_structure_id: structureId,
        term_label: termLabel,
        installment_label: installmentLabel,
        due_date: dueDate,
      });
      toast.success(`${res.created} invoices generated, ${res.skipped_duplicates} duplicates skipped`);
      setPreview(null);
      setStep("config");
      onGenerated();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Generation failed");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      {step === "config" ? (
        <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
          <h3 className="text-sm font-semibold text-ink-strong">Bulk Term Billing</h3>
          <p className="mt-1 text-xs text-ink-500">
            Generate term invoices for all eligible students in one operation. Duplicates are skipped automatically.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Academic Year</span>
              <select
                value={academicYear}
                onChange={(e) => {
                  setAcademicYear(e.target.value);
                  setStructureId(null);
                  setInstallmentLabel("");
                }}
                className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
              >
                <option value="">— Select year —</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Fee Structure</span>
              <select
                value={String(structureId ?? "")}
                onChange={(e) => {
                  const id = e.target.value ? Number(e.target.value) : null;
                  setStructureId(id);
                  if (id) {
                    const s = structures.find((st) => st.id === id);
                    if (s?.installments?.[0]) setInstallmentLabel(s.installments[0].label);
                  }
                }}
                disabled={!academicYear}
                className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
              >
                <option value="">— Select structure —</option>
                {filteredStructures.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.program_or_grade || "All programs"} · {s.batch_id ? `Batch ${s.batch_id}` : "No batch"}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Term / Installment</span>
              <select
                value={installmentLabel}
                onChange={(e) => setInstallmentLabel(e.target.value)}
                className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
              >
                <option value="">— Select installment —</option>
                {structureId ? (
                  structures.find((s) => s.id === structureId)?.installments.map((inst) => (
                    <option key={inst.label} value={inst.label}>{inst.label} · ₹{inst.amount.toLocaleString("en-IN")}</option>
                  ))
                ) : null}
              </select>
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Term Label</span>
              <Input value={termLabel} onChange={(e) => setTermLabel(e.target.value)} placeholder="Term 1 / Q1 2026" />
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Due Date</span>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} min={new Date().toISOString().slice(0, 10)} />
            </label>
          </div>
          <div className="mt-4 flex justify-end">
            <Button size="sm" disabled={pending || !structureId || !termLabel || !installmentLabel || !dueDate} onClick={() => void runPreview()}>
              {pending ? "Previewing…" : "Preview"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
          <h3 className="text-sm font-semibold text-ink-strong">Preview — {preview?.eligible_count ?? 0} students to bill</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <StatCard label="Eligible Students" value={preview?.eligible_count ?? 0} />
            <StatCard label="Skipped (Duplicates)" value={preview?.skipped_duplicate_count ?? 0} tone="rejected" />
            <StatCard label="Total Billing Value" value={formatInr(preview?.total_billing_value ?? 0)} strong />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-ink-400">
                  <th className="py-2">Student</th>
                  <th className="py-2 text-right">Gross</th>
                  <th className="py-2 text-right">Concession</th>
                  <th className="py-2 text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {(preview?.preview ?? []).map((p, idx) => (
                  <tr key={idx} className="border-t" style={{ borderTopColor: "#f1f3f5" }}>
                    <td className="py-2 text-ink-800">{p.student_name} (M-{p.student_member_id})</td>
                    <td className="py-2 text-right tabular-nums">{formatInr(p.gross)}</td>
                    <td className="py-2 text-right tabular-nums text-emerald-700">{formatInr(p.concession)}</td>
                    <td className="py-2 text-right tabular-nums font-medium text-ink-900">{formatInr(p.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(preview?.preview?.length ?? 0) > 50 && (
              <p className="mt-2 text-xs text-ink-500">Showing first 50 of {preview?.eligible_count} students.</p>
            )}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => { setPreview(null); setStep("config"); }}>Back</Button>
            <Button size="sm" disabled={pending} onClick={() => void runGenerate()}>
              {pending ? "Generating…" : "Generate Invoices"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, tone, strong }: { label: string; value: number | string; tone?: "approved" | "rejected"; strong?: boolean }) {
  return (
    <div className="rounded-xl bg-white p-3 text-center" style={{ border: "1px solid #e4e7ec" }}>
      <p className="text-xs uppercase tracking-wider text-ink-500">{label}</p>
      <p className={`mt-1 tabular-nums font-semibold ${strong ? "text-xl" : "text-lg"} ${tone === "approved" ? "text-emerald-700" : tone === "rejected" ? "text-rose-700" : "text-ink-900"}`}>
        {value}
      </p>
    </div>
  );
}