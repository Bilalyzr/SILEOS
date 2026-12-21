import { Section } from "../shared/kit";
import { CatalogPanel } from "./CatalogPanel";
import { IssueForm } from "./IssueForm";
import { LoansTable } from "./LoansTable";

export function LibraryTab({ institutionId }: { institutionId: number }) {
  return (
    <div className="space-y-8">
      <Section title="Issue & return desk"><IssueForm institutionId={institutionId} /><LoansTable institutionId={institutionId} /></Section>
      <CatalogPanel institutionId={institutionId} />
    </div>
  );
}
