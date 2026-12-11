/**
 * CampusImpersonationBanner — the red session banner (Answers 2026-12-11:
 * "exactly like sashalms"). Mounted once in the Campus workspace shell; shows
 * whenever a campus impersonation session is live (per-tab sessionStorage
 * stash). Exit: best-effort POST /admin/impersonate/end (idempotent), restore
 * the stashed admin/superadmin tokens, navigate back to the campus workspace.
 */
import * as React from "react";
import { useNavigate } from "react-router-dom";
import { ShieldAlert, X } from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore, ADMIN_STASH_KEYS } from "@/store/auth";
import { campusImpersonationService } from "@/services/impersonationService";

export function CampusImpersonationBanner() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const endImpersonation = useAuthStore((s) => s.endImpersonation);
  const [exiting, setExiting] = React.useState(false);
  const [active, setActive] = React.useState(() => {
    try {
      return sessionStorage.getItem(ADMIN_STASH_KEYS.access) !== null;
    } catch {
      return false;
    }
  });

  // Re-check whenever the session user flips (start/end of a session).
  React.useEffect(() => {
    try {
      setActive(sessionStorage.getItem(ADMIN_STASH_KEYS.access) !== null);
    } catch {
      setActive(false);
    }
  }, [user]);

  if (!active) return null;

  const handleExit = async () => {
    if (exiting) return;
    setExiting(true);
    try {
      try {
        await campusImpersonationService.end();
      } catch {
        // Network/expired failures are fine — the close is idempotent and the
        // stale row is lazily closed by the audit feed.
      }
      const restored = endImpersonation();
      if (restored) {
        toast.success("Exited impersonation — back on your session");
        navigate("/institutions");
      } else {
        toast.error("No session to restore — please sign in again");
        navigate("/campus/login");
      }
    } finally {
      setExiting(false);
    }
  };

  return (
    <div
      role="alert"
      className="fixed top-0 left-0 right-0 z-[9999] flex items-center justify-between gap-3 bg-red-600 px-4 py-2 text-white shadow-lg"
    >
      <div className="flex items-center gap-2 text-sm font-medium">
        <ShieldAlert size={16} />
        <span>
          Viewing as{" "}
          <strong className="font-semibold">
            {user?.display_name || "campus account"}
          </strong>{" "}
          ({user?.role || "member"}) — 30-minute session
        </span>
      </div>
      <button
        type="button"
        onClick={() => void handleExit()}
        disabled={exiting}
        className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-sm font-semibold transition-colors hover:bg-white/25 disabled:opacity-60"
      >
        <X size={14} />
        {exiting ? "Exiting…" : "Exit impersonation"}
      </button>
    </div>
  );
}
