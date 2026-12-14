import { StatusBadge } from "@/components/shared/StatusBadge";

export const FEE_LABEL: Record<string, string> = { paid: "Paid", due: "Due", overdue: "Overdue", none: "No fee" };

/** The resident's hostel fee state as a badge. Read-only. */
export function FeeBadge({ status }: { status: string }) {
  return <StatusBadge status={status === "due" ? "pending" : status === "none" ? "draft" : status} label={FEE_LABEL[status] ?? status} />;
}
