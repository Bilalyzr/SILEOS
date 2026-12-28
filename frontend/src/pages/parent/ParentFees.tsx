/** /parent/fees: what is owed, what was paid and what was waived. */
import { FeesWorkspace } from "./components/FeesWorkspace";
import { ParentPageShell } from "./components/ParentPageShell";

export default function ParentFees() {
  return (
    <ParentPageShell title="Fees & Payments" subtitle="Pending fees, receipts, ledger and concessions." module="finance">
      {(child) => <FeesWorkspace child={child} />}
    </ParentPageShell>
  );
}
