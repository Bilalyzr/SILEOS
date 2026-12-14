import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelResident, type IdProofType } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { ResidentPicker } from "./ResidentPicker";

const ID_PROOFS: { value: IdProofType; label: string }[] = [
  { value: "aadhaar", label: "Aadhaar" }, { value: "passport", label: "Passport" }, { value: "driving_license", label: "Driving licence" },
  { value: "voter_id", label: "Voter ID" }, { value: "college_id", label: "College ID" }, { value: "other", label: "Other" },
];

/** Log a visitor in. The check-in time is the moment of saving, set by the server. */
export function VisitorForm({ iid, residents, onLogged }: { iid: number; residents: readonly HostelResident[]; onLogged: () => void }) {
  const [memberId, setMemberId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [proof, setProof] = useState<IdProofType | "">("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const log = useMutation({
    mutationFn: () => hostelApi.logVisitor(iid, { member_id: memberId!, visitor_name: name.trim(), relation: relation.trim(), phone: phone.trim(), id_proof_type: proof || undefined }),
    onSuccess: (row) => {
      toast.success(`${row.visitor_name} logged in`);
      setMemberId(null); setName(""); setRelation(""); setProof(""); setPhone(""); setError("");
      onLogged();
    },
    onError: (cause) => setError(errorMessage(cause, "The visitor could not be logged.")),
  });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (memberId && name.trim()) log.mutate(); }}>
      {error && <p role="alert" className="campus-error">{error}</p>}
      <ResidentPicker label="Visiting" residents={residents} value={memberId} onChange={setMemberId} />
      <div className="campus-form-grid">
        <label className="campus-form">Visitor name<input className="campus-select" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="campus-form">Relation<input className="campus-select" maxLength={60} value={relation} onChange={(e) => setRelation(e.target.value)} placeholder="Mother" /></label>
        <label className="campus-form">ID proof shown
          <select className="campus-select" value={proof} onChange={(e) => setProof(e.target.value as IdProofType | "")}>
            <option value="">Not shown</option>
            {ID_PROOFS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <label className="campus-form">Phone<input className="campus-select" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="campus-form">Check-in time<input className="campus-select" readOnly aria-readonly="true" value="Now (set when you save)" /></label>
      </div>
      <div className="flex justify-end"><Button type="submit" disabled={!memberId || !name.trim() || log.isPending}>{log.isPending ? "Logging…" : "Log visitor in"}</Button></div>
    </form>
  );
}
