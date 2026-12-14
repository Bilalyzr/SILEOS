import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type BlockGender } from "@/api/campus-hostel";
import { usePermission } from "@/auth/rbac/usePermission";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { useWardens } from "../hostel-queries";

/** "Add block". Rooms are added afterwards, one at a time. */
export function BlockFormModal({ iid, open, onClose, onCreated }: { iid: number; open: boolean; onClose: () => void; onCreated: (id: number) => void }) {
  const wardens = useWardens(iid);
  const { can } = usePermission();
  const [error, setError] = useState("");
  const create = useMutation({
    mutationFn: (form: FormData) => {
      const fee = String(form.get("fee") || "").trim();
      const floors = Number(form.get("floors"));
      return hostelApi.createBlock(iid, {
        name: String(form.get("name") || "").trim(),
        warden_member_id: Number(form.get("warden")) || null,
        gender: String(form.get("policy") || "any") as BlockGender,
        curfew_time: String(form.get("curfew") || "") || null,
        total_floors: floors > 0 ? floors : null,
        fee_amount: fee || null,
        currency: "INR",
        rooms: [],
      });
    },
    onSuccess: (block) => {
      toast.success(`${block.name} created`);
      setError("");
      onCreated(block.id);
    },
    onError: (cause) => setError(errorMessage(cause, "The block could not be created.")),
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Add block">
      <form
        className="campus-form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate(new FormData(e.currentTarget));
        }}
      >
        {error && <p role="alert" className="campus-error">{error}</p>}
        <label className="campus-form">Block name<input className="campus-select" name="name" required maxLength={120} placeholder="Block A" /></label>
        <label className="campus-form">
          Who lives here
          <select className="campus-select" name="policy" defaultValue="any">
            <option value="any">Coed (everyone)</option>
            <option value="male">Boys</option>
            <option value="female">Girls</option>
            <option value="staff">Staff</option>
          </select>
        </label>
        <label className="campus-form">
          Warden
          <select className="campus-select" name="warden" defaultValue="">
            <option value="">Not assigned</option>
            {wardens.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
        <label className="campus-form">Curfew<input className="campus-select" name="curfew" type="time" /></label>
        <label className="campus-form">Floors<input className="campus-select" name="floors" type="number" min={1} max={100} /></label>
        {can("finance.fees.view") && (
          <label className="campus-form">Hostel fee per year (optional)<input className="campus-select" name="fee" type="number" min={0} step="0.01" /></label>
        )}
        <div className="campus-form-actions flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={create.isPending}>{create.isPending ? "Creating…" : "Create block"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
