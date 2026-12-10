/**
 * The 403 screen: shown by ProtectedRoute on direct URL entry without the
 * permission, and inline (variant="panel") when a workspace section is
 * refused. The back button returns to the role's own landing route.
 */
import { Link, useLocation } from "react-router-dom";
import { Lock } from "lucide-react";
import { usePermission } from "./usePermission";

export function AccessDenied({
  variant = "screen",
  permission,
  message,
}: {
  /** screen = full page; panel = embeddable card for section refusals. */
  variant?: "screen" | "panel";
  /** The permission key that was required (shown for transparency). */
  permission?: string;
  message?: string;
}) {
  const { getDefaultRoute } = usePermission();
  const location = useLocation();
  const home = getDefaultRoute();
  const body =
    message ??
    `Your role does not have access to${permission ? ` "${permission}"` : " this area"}.`;

  return (
    <div
      role="alert"
      data-testid="access-denied"
      className={
        variant === "screen"
          ? "flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center"
          : "flex flex-col items-center justify-center gap-3 rounded-xl border border-ink-900/10 bg-limestone-50 px-6 py-10 text-center"
      }
    >
      <span className="grid size-12 place-items-center rounded-full bg-ink-900/5 text-ink-700">
        <Lock size={22} />
      </span>
      <h1 className={variant === "screen" ? "text-2xl font-semibold" : "text-lg font-semibold"}>
        403 — Access Denied
      </h1>
      <p className="max-w-md text-sm text-ink-600">
        {body}
        {location.pathname ? (
          <span className="block font-mono text-xs text-ink-400">{location.pathname}</span>
        ) : null}
      </p>
      <Link
        to={home}
        className="rounded-pill bg-ink-900 px-5 py-2 text-sm font-medium text-limestone-50 transition-colors hover:bg-ink-800"
      >
        Back to my dashboard
      </Link>
    </div>
  );
}
