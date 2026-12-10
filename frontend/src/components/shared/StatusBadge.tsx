/**
 * Status → Badge: one mapping for every campus status string
 * (open/done/pending/approved/rejected/active/suspended/paid…).
 */
import { Badge } from "@/components/ui/badge";
import type { CampusTone } from "@/api/campus-os";

const STATUS_TONES: Record<string, CampusTone> = {
  active: "success",
  approved: "success",
  paid: "success",
  published: "success",
  verified: "success",
  linked: "success",
  done: "success",
  pending: "warning",
  unverified: "warning",
  awaiting: "warning",
  open: "warning",
  in_progress: "warning",
  overdue: "danger",
  rejected: "danger",
  declined: "danger",
  failed: "danger",
  suspended: "danger",
  cancelled: "neutral",
  closed: "neutral",
  draft: "neutral",
};

const TONE_BADGE_VARIANT: Record<CampusTone, "success" | "warning" | "danger" | "neutral" | "default"> = {
  orange: "default",
  success: "success",
  warning: "warning",
  danger: "danger",
  neutral: "neutral",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const key = (status ?? "").toLowerCase();
  const tone = STATUS_TONES[key] ?? "neutral";
  return (
    <Badge variant={TONE_BADGE_VARIANT[tone]} size="sm">
      {label ?? key}
    </Badge>
  );
}
