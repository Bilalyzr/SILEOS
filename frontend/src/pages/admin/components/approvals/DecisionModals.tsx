import * as React from "react";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { TextInput } from "../shared/kit";

/** Approve needs only a confirmation; Reject needs a remark of at least three characters, which the requester is told. */
export function DecisionModals({ mode, title, pending, onCancel, onApprove, onReject }: {
  mode: "approve" | "reject" | null; title: string; pending: boolean; onCancel: () => void; onApprove: () => void; onReject: (remark: string) => void;
}) {
  const [remark, setRemark] = React.useState("");
  React.useEffect(() => { if (mode === null) setRemark(""); }, [mode]);
  return (
    <>
      <ConfirmModal open={mode === "approve"} title="Approve this request?" message={`${title}. The change reaches the owning module immediately.`} confirmLabel="Approve" pending={pending} onCancel={onCancel} onConfirm={onApprove} />
      <ConfirmModal
        open={mode === "reject"} title="Reject this request?" danger confirmLabel="Reject" pending={pending} confirmDisabled={remark.trim().length < 3} onCancel={onCancel} onConfirm={() => onReject(remark.trim())}
        message={<span className="block space-y-2"><span className="block">{title}. A remark is required; the requester will see it.</span>
          <TextInput aria-label="Rejection remark" placeholder="Why is this rejected?" value={remark} onChange={(e) => setRemark(e.target.value)} /></span>}
      />
    </>
  );
}
