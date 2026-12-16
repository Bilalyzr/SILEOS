/** Fee Structures Config (Tab 1 of Reports): manage Academic Year FeeStructure
 * templates per Program/Batch with itemized amounts, installment schedule,
 * and Late Fee rules (grace days, flat/daily rate, cap). */
import { useState, useMemo } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { financeService, type FeeStructure, type FeeHead } from "@/services/financeService";
import { formatInr } from "../finance-helpers";

const CATEGORIES = ["TUITION", "ADMISSION", "EXAM", "LAB", "HOSTEL", "TRANSPORT", "DEPOSIT", "PENALTY", "OTHER"];

export function StructuresTab({
  iid,
  structures,
  heads,
  loading,
  onChanged,
}: {
  iid: number;
  structures: FeeStructure[];
  heads: FeeHead[];
  loading: boolean;
  onChanged: () => void;
}) {
  const [drawer, setDrawer] = useState<FeeStructure | null>(null);
  const [newStructure, setNewStructure] = useState({
    academic_year: "",
    program_or_grade: "",
    batch_id: null,
    items: [] as { feeHeadId: number; amount: number; frequency: string }[],
    installments: [] as { label: string; due_date: string; amount: number }[],
    late_fee_grace_days: 0,
    late_fee_type: "FLAT" as "FLAT" | "DAILY",
    late_fee_amount: 0,
    late_fee_max_cap: null as number | null,
  });
  const [pending, setPending] = useState(false);

  const openDrawer = (s: FeeStructure) => setDrawer(s);
  const closeDrawer = () => setDrawer(null);

  const addItem = () => setNewStructure({ ...newStructure, items: [...newStructure.items, { feeHeadId: 0, amount: 0, frequency: "TERM" }] });
  const removeItem = (idx: number) => setNewStructure({ ...newStructure, items: newStructure.items.filter((_, i) => i !== idx) });
  const updateItem = (idx: number, field: "feeHeadId" | "amount" | "frequency", value: number | string) =>
    setNewStructure({ ...newStructure, items: newStructure.items.map((it, i) => i === idx ? { ...it, [field]: value } : it) });

  const addInstallment = () => setNewStructure({ ...newStructure, installments: [...newStructure.installments, { label: "", due_date: "", amount: 0 }] });
  const removeInstallment = (idx: number) => setNewStructure({ ...newStructure, installments: newStructure.installments.filter((_, i) => i !== idx) });
  const updateInstallment = (idx: number, field: "label" | "due_date" | "amount", value: string | number) =>
    setNewStructure({ ...newStructure, installments: newStructure.installments.map((it, i) => i === idx ? { ...it, [field]: value } : it) });

  const submitStructure = async () => {
    if (!newStructure.academic_year || !newStructure.program_or_grade || newStructure.items.length === 0 || newStructure.installments.length === 0) {
      toast.error("Academic year, program, at least one item, and one installment are required");
      return;
    }
    setPending(true);
    try {
      await financeService.createStructure(iid, {
        academic_year: newStructure.academic_year,
        program_or_grade: newStructure.program_or_grade,
        batch_id: newStructure.batch_id,
        items: newStructure.items,
        installments: newStructure.installments,
        late_fee_grace_days: newStructure.late_fee_grace_days,
        late_fee_type: newStructure.late_fee_type,
        late_fee_amount: newStructure.late_fee_amount,
        late_fee_max_cap: newStructure.late_fee_max_cap,
      });
      toast.success("Fee structure created");
      setNewStructure({ academic_year: "", program_or_grade: "", batch_id: null, items: [], installments: [], late_fee_grace_days: 0, late_fee_type: "FLAT", late_fee_amount: 0, late_fee_max_cap: null });
      onChanged();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Creation failed");
    } finally {
      setPending(false);
    }
  };

  const headOptions = useMemo(() => heads.map((h) => ({ label: `${h.code} — ${h.name}`, value: h.id })), [heads]);

  const columns: DataTableColumn<FeeStructure>[] = [
    { key: "academic_year", header: "Academic Year" },
    { key: "program_or_grade", header: "Program / Grade" },
    { key: "batch_id", header: "Batch", render: (r) => r.batch_id ? `#${r.batch_id}` : "All" },
    {
      key: "items", header: "Items",
      render: (r) => r.items.map((it) => {
        const head = heads.find((h) => h.id === it.feeHeadId);
        return `${head?.code ?? `Head #${it.feeHeadId}`}: ${formatInr(it.amount)} (${it.frequency})`;
      }).join(", "),
    },
    {
      key: "installments", header: "Installments",
      render: (r) => r.installments.map((ins) => `${ins.label}: ${formatInr(ins.amount)} due ${ins.due_date}`).join("; "),
    },
    { key: "late_fee_grace_days", header: "Grace Days" },
    { key: "late_fee_type", header: "Late Fee Type" },
    { key: "late_fee_amount", header: "Late Fee Amt", render: (r) => formatInr(r.late_fee_amount) },
    { key: "late_fee_max_cap", header: "Late Fee Cap", render: (r) => r.late_fee_max_cap ? formatInr(r.late_fee_max_cap) : "—" },
    { key: "created_at", header: "Created", render: (r) => r.created_at ? r.created_at.slice(0, 10) : "—" },
    {
      key: "actions", header: "",
      render: (r) => <Button variant="outline" size="sm" onClick={() => openDrawer(r)}>View</Button>,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-ink-strong">Fee Structures Config</h3>
        <Button size="sm" onClick={() => setDrawer({ id: 0, academic_year: "", program_or_grade: "", batch_id: null, items: [], installments: [], late_fee_grace_days: 0, late_fee_type: "FLAT", late_fee_amount: 0, late_fee_max_cap: null, created_at: null } as FeeStructure)}>
          + Add Fee Structure
        </Button>
      </div>

      <DataTable<FeeStructure>
        rows={structures}
        loading={loading}
        rowKey={(r) => r.id}
        searchKeys={["academic_year", "program_or_grade"]}
        searchPlaceholder="Search academic year / program…"
        filters={[
          {
            key: "academic_year", label: "Academic Year",
            options: Array.from(new Set(structures.map((s) => s.academic_year))).sort().reverse().map((y) => ({ label: y, value: y })),
            predicate: (row, value) => row.academic_year === value,
          },
        ]}
        exportCsv={{ filename: `fee-structures-${iid}` }}
        emptyTitle="No fee structures defined"
        columns={columns}
      />

      {drawer ? (
        <DetailDrawer
          open={true}
          title={drawer.id ? `Fee Structure: ${drawer.academic_year} — ${drawer.program_or_grade}` : "Add Fee Structure"}
          onClose={closeDrawer}
          footer={
            drawer.id ? (
              <Button variant="outline" size="sm" onClick={closeDrawer}>Close</Button>
            ) : (
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={closeDrawer}>Cancel</Button>
                <Button size="sm" disabled={pending || !newStructure.academic_year || !newStructure.program_or_grade || newStructure.items.length === 0 || newStructure.installments.length === 0} onClick={() => void submitStructure()}>
                  {pending ? "Creating…" : "Create Fee Structure"}
                </Button>
              </div>
            )
          }
        >
          {drawer.id === 0 ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs text-ink-600">
                  <span className="mb-1 block">Academic Year *</span>
                  <Input value={newStructure.academic_year} onChange={(e) => setNewStructure({ ...newStructure, academic_year: e.target.value })} placeholder="2026-27" />
                </label>
                <label className="block text-xs text-ink-600">
                  <span className="mb-1 block">Program / Grade *</span>
                  <Input value={newStructure.program_or_grade} onChange={(e) => setNewStructure({ ...newStructure, program_or_grade: e.target.value })} placeholder="Grade 10 / B.Tech CSE" />
                </label>
                <label className="block text-xs text-ink-600">
                  <span className="mb-1 block">Batch ID (optional)</span>
                  <Input type="number" min={1} value={newStructure.batch_id ?? ""} onChange={(e) => setNewStructure({ ...newStructure, batch_id: e.target.value ? Number(e.target.value) : null })} placeholder="Leave empty for all batches" />
                </label>
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-medium text-ink-700">Line Items</span>
                  <Button variant="outline" size="sm" onClick={addItem}>+ Add Item</Button>
                </div>
                {newStructure.items.length === 0 ? (
                  <p className="text-xs text-ink-500">No items yet. Add at least one.</p>
                ) : (
                  <div className="space-y-2 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs uppercase tracking-wider text-ink-400">
                          <th className="py-1">Fee Head</th>
                          <th className="py-1 text-right">Amount</th>
                          <th className="py-1">Frequency</th>
                          <th className="py-1" />
                        </tr>
                      </thead>
                      <tbody>
                        {newStructure.items.map((it, idx) => (
                          <tr key={idx} className="border-t" style={{ borderTopColor: "#f1f3f5" }}>
                            <td className="py-2">
                              <select
                                value={String(it.feeHeadId)}
                                onChange={(e) => updateItem(idx, "feeHeadId", Number(e.target.value))}
                                className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                              >
                                <option value="0">— Select fee head —</option>
                                {headOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                              </select>
                            </td>
                            <td className="py-2 text-right">
                              <Input type="number" min={0} step={0.01} value={it.amount} onChange={(e) => updateItem(idx, "amount", Number(e.target.value) || 0)} className="w-28 text-right tabular-nums" />
                            </td>
                            <td className="py-2">
                              <select
                                value={it.frequency}
                                onChange={(e) => updateItem(idx, "frequency", e.target.value)}
                                className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                              >
                                <option value="MONTHLY">Monthly</option>
                                <option value="QUARTERLY">Quarterly</option>
                                <option value="TERM">Per Term</option>
                                <option value="ANNUAL">Annual</option>
                              </select>
                            </td>
                            <td className="py-2 text-right">
                              <Button variant="ghost" size="sm" className="text-rose-600" onClick={() => removeItem(idx)}>Remove</Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-medium text-ink-700">Installment Schedule</span>
                  <Button variant="outline" size="sm" onClick={addInstallment}>+ Add Installment</Button>
                </div>
                {newStructure.installments.length === 0 ? (
                  <p className="text-xs text-ink-500">No installments yet. Add at least one.</p>
                ) : (
                  <div className="space-y-2 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-xs uppercase tracking-wider text-ink-400">
                          <th className="py-1">Label</th>
                          <th className="py-1">Due Date</th>
                          <th className="py-1 text-right">Amount</th>
                          <th className="py-1" />
                        </tr>
                      </thead>
                      <tbody>
                        {newStructure.installments.map((ins, idx) => (
                          <tr key={idx} className="border-t" style={{ borderTopColor: "#f1f3f5" }}>
                            <td className="py-2">
                              <Input value={ins.label} onChange={(e) => updateInstallment(idx, "label", e.target.value)} placeholder="Term 1" className="w-full" />
                            </td>
                            <td className="py-2">
                              <Input type="date" value={ins.due_date} onChange={(e) => updateInstallment(idx, "due_date", e.target.value)} className="w-36" />
                            </td>
                            <td className="py-2 text-right">
                              <Input type="number" min={0} step={0.01} value={ins.amount} onChange={(e) => updateInstallment(idx, "amount", Number(e.target.value) || 0)} className="w-28 text-right tabular-nums" />
                            </td>
                            <td className="py-2 text-right">
                              <Button variant="ghost" size="sm" className="text-rose-600" onClick={() => removeInstallment(idx)}>Remove</Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block text-xs text-ink-600">
                  <span className="mb-1 block">Late Fee Grace Days</span>
                  <Input type="number" min={0} value={newStructure.late_fee_grace_days} onChange={(e) => setNewStructure({ ...newStructure, late_fee_grace_days: Number(e.target.value) || 0 })} />
                </label>
                <label className="block text-xs text-ink-600">
                  <span className="mb-1 block">Late Fee Type</span>
                  <select
                    value={newStructure.late_fee_type}
                    onChange={(e) => setNewStructure({ ...newStructure, late_fee_type: e.target.value as "FLAT" | "DAILY" })}
                    className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                  >
                    <option value="FLAT">Flat</option>
                    <option value="DAILY">Daily</option>
                  </select>
                </label>
                <label className="block text-xs text-ink-600">
                  <span className="mb-1 block">Late Fee Amount (₹)</span>
                  <Input type="number" min={0} step={0.01} value={newStructure.late_fee_amount} onChange={(e) => setNewStructure({ ...newStructure, late_fee_amount: Number(e.target.value) || 0 })} />
                </label>
                <label className="block text-xs text-ink-600">
                  <span className="mb-1 block">Late Fee Max Cap (₹, optional)</span>
                  <Input type="number" min={0} step={0.01} value={newStructure.late_fee_max_cap ?? ""} onChange={(e) => setNewStructure({ ...newStructure, late_fee_max_cap: e.target.value ? Number(e.target.value) : null })} />
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-2 text-sm">
              <p><span className="font-medium text-ink-700">Academic Year:</span> {drawer.academic_year}</p>
              <p><span className="font-medium text-ink-700">Program:</span> {drawer.program_or_grade}</p>
              <p><span className="font-medium text-ink-700">Batch:</span> {drawer.batch_id ? `#${drawer.batch_id}` : "All"}</p>
              <p><span className="font-medium text-ink-700">Items:</span> {drawer.items.length}</p>
              <p><span className="font-medium text-ink-700">Installments:</span> {drawer.installments.length}</p>
              <p><span className="font-medium text-ink-700">Grace Days:</span> {drawer.late_fee_grace_days}</p>
              <p><span className="font-medium text-ink-700">Late Fee:</span> {drawer.late_fee_type} {formatInr(drawer.late_fee_amount)}</p>
              <p><span className="font-medium text-ink-700">Max Cap:</span> {drawer.late_fee_max_cap ? formatInr(drawer.late_fee_max_cap) : "—"}</p>
            </div>
          )}
        </DetailDrawer>
      ) : null}
    </div>
  );
}

import { useState } from "react";
import { formatInr } from "../finance-helpers";