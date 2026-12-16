/** Vendors Directory (Tab 2): manage campus vendors/suppliers with name,
 * category, tax/GST ID, contact, bank details, status. */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { financeService, type FinanceVendor } from "@/services/financeService";
import { formatInr } from "../finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";

export function VendorsTab({
  iid,
  vendors,
  loading,
  onChanged,
}: {
  iid: number;
  vendors: FinanceVendor[];
  loading: boolean;
  onChanged: () => void;
}) {
  const [drawer, setDrawer] = useState<FinanceVendor | null>(null);
  const [newVendor, setNewVendor] = useState({
    name: "",
    category: "",
    gst_or_tax_id: "",
    contact_phone: "",
    bank_details: "",
    status: "ACTIVE" as "ACTIVE" | "SUSPENDED",
  });
  const [pending, setPending] = useState(false);

  const openDrawer = (v: FinanceVendor) => setDrawer(v);
  const closeDrawer = () => setDrawer(null);

  const submitVendor = async () => {
    if (!newVendor.name.trim()) {
      toast.error("Vendor name is required");
      return;
    }
    setPending(true);
    try {
      await financeService.createVendor(iid, newVendor);
      toast.success("Vendor created");
      setNewVendor({ name: "", category: "", gst_or_tax_id: "", contact_phone: "", bank_details: "", status: "ACTIVE" });
      onChanged();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Creation failed");
    } finally {
      setPending(false);
    }
  };

  const updateVendor = async () => {
    if (!drawer) return;
    setPending(true);
    try {
      await financeService.updateVendor(iid, drawer.id, {
        name: newVendor.name,
        category: newVendor.category,
        gst_or_tax_id: newVendor.gst_or_tax_id,
        contact_phone: newVendor.contact_phone,
        bank_details: newVendor.bank_details,
        status: newVendor.status,
      });
      toast.success("Vendor updated");
      closeDrawer();
      onChanged();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Update failed");
    } finally {
      setPending(false);
    }
  };

  const columns: DataTableColumn<FinanceVendor>[] = [
    { key: "name", header: "Vendor" },
    { key: "category", header: "Category" },
    { key: "gst_or_tax_id", header: "GST / Tax ID" },
    { key: "contact_phone", header: "Phone" },
    { key: "bank_details", header: "Bank Details", render: (r) => r.bank_details.slice(0, 30) + (r.bank_details.length > 30 ? "…" : "") },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status.toLowerCase()} label={r.status} /> },
    { key: "created_at", header: "Created", render: (r) => r.created_at ? r.created_at.slice(0, 10) : "—" },
    {
      key: "actions", header: "",
      render: (r) => (
        <Button variant="outline" size="sm" onClick={() => { setNewVendor(r); setDrawer(r); }}>Edit</Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-ink-strong">Vendors Directory</h3>
        <Button size="sm" onClick={() => { setNewVendor({ name: "", category: "", gst_or_tax_id: "", contact_phone: "", bank_details: "", status: "ACTIVE" }); setDrawer({ id: 0, name: "", category: "", gst_or_tax_id: "", contact_phone: "", bank_details: "", status: "ACTIVE", created_at: null } as FinanceVendor); }}>
          + Add Vendor
        </Button>
      </div>

      <DataTable<FinanceVendor>
        rows={vendors}
        loading={loading}
        rowKey={(r) => r.id}
        searchKeys={["name", "category", "gst_or_tax_id", "contact_phone"]}
        searchPlaceholder="Search vendor…"
        filters={[
          {
            key: "status", label: "Status",
            options: ["ACTIVE", "SUSPENDED"].map((v) => ({ label: v, value: v })),
            predicate: (row, value) => row.status === value,
          },
        ]}
        exportCsv={{ filename: `vendors-${iid}` }}
        emptyTitle="No vendors"
        columns={columns}
      />

      {drawer ? (
        <DetailDrawer
          open={true}
          title={drawer.id ? `Vendor: ${drawer.name}` : "Add Vendor"}
          onClose={closeDrawer}
          footer={
            drawer.id ? (
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={closeDrawer}>Cancel</Button>
                <Button size="sm" disabled={pending} onClick={() => void updateVendor()}>
                  {pending ? "Saving…" : "Update Vendor"}
                </Button>
              </div>
            ) : (
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={closeDrawer}>Cancel</Button>
                <Button size="sm" disabled={pending || !newVendor.name.trim()} onClick={() => void submitVendor()}>
                  {pending ? "Creating…" : "Create Vendor"}
                </Button>
              </div>
            )
          }
        >
          {drawer.id === 0 ? (
            <div className="space-y-3">
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Vendor Name *</span>
                <Input value={newVendor.name} onChange={(e) => setNewVendor({ ...newVendor, name: e.target.value })} placeholder="ABC Suppliers" />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Category</span>
                <Input value={newVendor.category} onChange={(e) => setNewVendor({ ...newVendor, category: e.target.value })} placeholder="Lab Supplies / Utilities / Events…" />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">GST / Tax ID</span>
                <Input value={newVendor.gst_or_tax_id} onChange={(e) => setNewVendor({ ...newVendor, gst_or_tax_id: e.target.value })} placeholder="GST123456789" />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Contact Phone</span>
                <Input value={newVendor.contact_phone} onChange={(e) => setNewVendor({ ...newVendor, contact_phone: e.target.value })} placeholder="9876543210" />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Bank Details</span>
                <Input value={newVendor.bank_details} onChange={(e) => setNewVendor({ ...newVendor, bank_details: e.target.value })} placeholder="HDFC A/c 1234567890 IFSC HDFC0001234" />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Status</span>
                <select
                  value={newVendor.status}
                  onChange={(e) => setNewVendor({ ...newVendor, status: e.target.value as "ACTIVE" | "SUSPENDED" })}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>
              </label>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <p><span className="font-medium text-ink-700">Category:</span> {drawer.category || "—"}</p>
              <p><span className="font-medium text-ink-700">GST / Tax ID:</span> {drawer.gst_or_tax_id || "—"}</p>
              <p><span className="font-medium text-ink-700">Phone:</span> {drawer.contact_phone || "—"}</p>
              <p><span className="font-medium text-ink-700">Bank:</span> {drawer.bank_details || "—"}</p>
              <StatusBadge status={drawer.status.toLowerCase()} label={drawer.status} />
            </div>
          )}
        </DetailDrawer>
      ) : null}
    </div>
  );
}

import { useState } from "react";