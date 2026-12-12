import type { LucideIcon } from "lucide-react";
import { AlertCircle, Inbox, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { CampusTone } from "@/api/campus-os";

export function CampusOsLoading({ label }: { label: string }) {
  return (
    <div className="campus-os-skeleton-grid" role="status" aria-label={label}>
      {[1, 2, 3, 4].map((item) => (
        <span className="campus-os-skeleton" aria-hidden="true" key={item} />
      ))}
    </div>
  );
}

export function CampusOsError({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  return (
    <div className="campus-os-inline-error" role="alert">
      <span className="flex items-center gap-2">
        <AlertCircle size={17} aria-hidden="true" /> {message}
      </span>
      <Button size="sm" variant="outline" leftIcon={<RotateCcw size={14} />} onClick={retry}>
        Try again
      </Button>
    </div>
  );
}

export function CampusOsEmpty({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="campus-os-table-empty">
      <Icon size={27} aria-hidden="true" />
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function CampusOsBadge({
  children,
  tone = "orange",
}: {
  children: React.ReactNode;
  tone?: CampusTone;
}) {
  return (
    <span className="campus-os-badge" data-tone={tone}>
      {children}
    </span>
  );
}

export function initials(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function formatMoney(amount: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(value?: string | null) {
  if (!value) return "No date";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: parsed.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

export function formatTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function readable(value: string) {
  return value.replace(/_/g, " ");
}

export function errorMessage(error: unknown, fallback: string) {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error
  ) {
    const response = (error as {
      response?: { data?: { detail?: string; message?: string } };
    }).response;
    return response?.data?.detail || response?.data?.message || fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** Server tones ("green", "amber", "blue") and design tones share one set of colours. */
const METRIC_TONE: Record<string, string> = { green: "success", amber: "warning", red: "danger", blue: "neutral" };
export const metricTone = (tone?: string) => (tone ? (METRIC_TONE[tone] ?? tone) : undefined);

/** The one key-number tile used by every Campus OS dashboard and section. */
export function CampusOsMetric({
  label,
  value,
  detail,
  tone,
  icon: Icon,
  progress,
  badge,
  to,
  delta,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: string;
  icon?: LucideIcon;
  /** 0 to 100: drawn as a bar under the value. */
  progress?: number | null;
  badge?: ReactNode;
  /** Makes the whole tile a link to the page that holds the figure. */
  to?: string;
  /** The change against the previous period, when the dashboard is comparing. */
  delta?: { text: string; good: boolean | null } | null;
}) {
  const body = (
    <article className="campus-os-metric" data-tone={metricTone(tone)} data-linked={to ? "true" : undefined}>
      <div className="campus-os-metric-head">
        <span>{label}</span>
        {Icon && (
          <span className="campus-os-metric-icon">
            <Icon size={17} aria-hidden="true" />
          </span>
        )}
      </div>
      <strong>{value}</strong>
      {progress != null && (
        <div className="campus-os-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
      )}
      <footer>
        {badge}
        {detail != null && <span>{detail}</span>}
        {delta && <span className="campus-os-delta" data-good={delta.good === null ? "flat" : String(delta.good)}>{delta.text}</span>}
      </footer>
    </article>
  );
  return to ? (
    <Link to={to} className="campus-os-metric-link" aria-label={`${label}: ${typeof value === "string" || typeof value === "number" ? value : ""}. Open`}>
      {body}
    </Link>
  ) : (
    body
  );
}

/** The one titled panel used by every Campus OS dashboard. */
export function CampusOsPanel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="campus-os-panel" aria-label={title}>
      <header className="campus-os-panel-head">
        <div>
          <h2>{title}</h2>
        </div>
        {action}
      </header>
      <div className="campus-os-panel-body pt-4">{children}</div>
    </section>
  );
}
