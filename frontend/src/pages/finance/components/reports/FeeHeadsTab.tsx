/** Fee Heads Master Catalog (Tab 1 of Reports): manage FeeHead master catalog
 * (Tuition, Admission, Lab, Exam, Hostel Tier, Transport Zone, Deposit). */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { financeService, type FeeHead } from "@/services/financeService";
import { formatInr } from "../finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";

export function FeeHeadsTab({
  iid,
  heads,
  loading,
  onChanged,
}: {
  iid: number;
  heads: FeeHead[];
  loading: boolean;
  onChanged: () => void;
}) {
  const [drawer, setDrawer] = useState<FeeHead | null>(null);
  const [newHead, setNewHead] = useState({
    code: "",
    name: "",
    category: "OTHER",
    is_refundable: false,
    is_recurring: false,
  });
  const [pending, setPending] = useState(false);

  const openDrawer = (h: FeeHead) => setDrawer(h);
  const closeDrawer = () => setDrawer(null);

  const submitHead = async () => {
    if (!newHead.code.trim() || !newHead.name.trim()) {
      toast.error("Code and name are required");
      return;
    }
    setPending(true);
    try {
      await financeService.createHead(iid, newHead);
      toast.success("Fee head created");
      setNewHead({ code: "", name: "", category: "OTHER", is_refundable: false, is_recurring: false });
      onChanged();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Creation failed");
    } finally {
      setPending(false);
    }
  };

  const columns: DataTableColumn<FeeHead>[] = [
    { key: "code", header: "Code" },
    { key: "name", header: "Name" },
    { key: "category", header: "Category" },
    {
      key: "is_refundable", header: "Refundable",
      render: (r) => <StatusBadge status={r.is_refundable ? "approved" : "neutral"} label={r.is_refundable ? "Yes" : "No"} />,
    },
    {
      key: "is_recurring", header: "Recurring",
      render: (r) => <StatusBadge status={r.is_recurring ? "approved" : "neutral"} label={r.is_recurring ? "Yes" : "No"} />,
    },
    { key: "created_at", header: "Created", render: (r) => r.created_at ? r.created_at.slice(0, 10) : "—" },
    {
      key: "actions", header: "",
      render: (r) => (
        <Button variant="outline" size="sm" onClick={() => openDrawer(r)}>View</Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-ink-strong">Fee Heads Master Catalog</h3>
        <Button size="sm" onClick={() => setDrawer({ id: 0, code: "", name: "", category: "OTHER", is_refundable: false, is_recurring: false, created_at: null } as FeeHead)}>
          + Add Fee Head
        </Button>
      </div>

      <DataTable<FeeHead>
        rows={heads}
        loading={loading}
        rowKey={(r) => r.id}
        searchKeys={["code", "name", "category"]}
        searchPlaceholder="Search fee head…"
        filters={[
          {
            key: "category", label: "Category",
            options: ["TUITION", "ADMISSION", "EXAM", "LAB", "HOSTEL", "TRANSPORT", "DEPOSIT", "PENALTY", "OTHER"].map((v) => ({ label: v, value: v })),
            predicate: (row, value) => row.category === value,
          },
        ]}
        exportCsv={{ filename: `fee-heads-${iid}` }}
        emptyTitle="No fee heads defined"
        columns={columns}
      />

      {drawer ? (
        <DetailDrawer
          open={true}
          title={drawer.id ? `Fee Head: ${drawer.code} — ${drawer.name}` : "Add Fee Head"}
          onClose={closeDrawer}
          footer={
            drawer.id ? (
              <Button variant="outline" size="sm" onClick={closeDrawer}>Close</Button>
            ) : (
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={closeDrawer}>Cancel</Button>
                <Button size="sm" disabled={pending || !newHead.code.trim() || !newHead.name.trim()} onClick={() => void submitHead()}>
                  {pending ? "Creating…" : "Create Fee Head"}
                </Button>
              </div>
            )
          }
        >
          {drawer.id === 0 ? (
            <div className="space-y-3">
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Code *</span>
                <Input value={newHead.code} onChange={(e) => setNewHead({ ...newHead, code: e.target.value.toUpperCase() })} placeholder="TUITION" maxLength={40} />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Name *</span>
                <Input value={newHead.name} onChange={(e) => setNewHead({ ...newHead, name: e.target.value })} placeholder="Tuition Fee" />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Category</span>
                <select
                  value={newHead.category}
                  onChange={(e) => setNewHead({ ...newHead, category: e.target.value })}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  <option value="TUITION">Tuition</option>
                  <option value="ADMISSION">Admission</option>
                  <option value="EXAM">Exam</option>
                  <option value="LAB">Lab</option>
                  <option value="HOSTEL">Hostel</option>
                  <option value="TRANSPORT">Transport</option>
                  <option value="DEPOSIT">Deposit</option>
                  <option value="PENALTY">Penalty</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Refundable</span>
                <select
                  value={String(newHead.is_refundable)}
                  onChange={(e) => setNewHead({ ...newHead, is_refundable: e.target.value === "true" })}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  <option value="false">No</option>
                  <option value="true">Yes</option>
                </select>
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Recurring</span>
                <select
                  value={String(newHead.is_recurring)}
                  onChange={(e) => setNewHead({ ...newHead, is_recurring: e.target.value === "true" })}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  <option value="false">No</option>
                  <option value="true">Yes</option>
                </select>
              </label>
            </div>
          ) : (
            <div className="space-y-2 text-sm">
              <p><span className="font-medium text-ink-700">Code:</span> {drawer.code}</p>
              <p><span className="font-medium text-ink-700">Name:</span> {drawer.name}</p>
              <p><span className="font-medium text-ink-700">Category:</span> {drawer.category}</p>
              <p><span className="font-medium text-ink-700">Refundable:</span> {drawer.is_refundable ? "Yes" : "No"}</p>
              <p><span className="font-medium text-ink-700">Recurring:</span> {drawer.is_recurring ? "Yes" : "No"}</p>
            </div>
          )}
        </DetailDrawer>
      ) : null}
    </div>
  );
}

import { useState } from "react";

async function submitHead(this: { iid: number; newHead: typeof newHead; onChanged: () => void; setPending: (v: boolean) => void; toast: typeof toast }) {
  try {
    await financeService.createHead(this.iid, this.newHead);
    this.toast.success("Fee head created");
    this.setNewHead({ code: "", name: "", category: "OTHER", is_refundable: false, is_recurring: false });
    this.onChanged();
  } catch (e: unknown) {
    this.toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Creation failed");
  } finally {
    this.setPending(false);
  }
}