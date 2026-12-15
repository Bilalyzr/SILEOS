/**
 * Warm the Campus OS route chunks during idle time (phase: perceived speed).
 *
 * Every route is a lazy chunk; on a high-latency link the first visit to each
 * page pays a full round trip (visible as a blank gap during page switches).
 * All sibling pages of a workspace share ONE chunk, so prefetching one import
 * per module file makes every later page switch in that workspace instant.
 *
 * Called once after the user is signed in — nothing runs for anonymous
 * visitors, and each call is a no-op once the module is already cached.
 */

let warmed = false;

export function prefetchCampusWorkspaces(): void {
  if (warmed) return;
  warmed = true;

  const modules: Promise<unknown>[] = [
    import("@/pages/institutions"),
    import("@/pages/campus/AcademicWorkspaces"),
    import("@/pages/campus/AdminShared"),
    import("@/pages/campus/AdmissionsWorkspace"),
    import("@/pages/campus/BatchesStaffWorkspaces"),
    import("@/pages/campus/FinanceWorkspace"),
    import("@/pages/campus/HostelWorkspace"),
    import("@/pages/campus/PeopleWorkspace"),
    import("@/pages/campus/ResourcesAdministrationWorkspaces"),
    import("@/pages/campus/StudentPortalPages"),
    import("@/pages/campus/TeacherPortalPages"),
    import("@/pages/campus/TransportWorkspace"),
    import("@/pages/campus/CampusRoleDashboard"),
  ];

  // Kick off after the browser is idle so first paint is never contended.
  const start = () => {
    for (const load of modules) {
      void load.catch(() => {
        /* prefetch failures are harmless — the route retries on navigation */
      });
    }
  };
  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(
      start,
      { timeout: 5000 },
    );
  } else {
    setTimeout(start, 2500);
  }
}
