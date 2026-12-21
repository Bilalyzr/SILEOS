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

  const modules: (() => Promise<unknown>)[] = [
    () => import("@/pages/institutions"),
    () => import("@/pages/campus/AcademicWorkspaces"),
    () => import("@/pages/campus/AdminShared"),
    () => import("@/pages/campus/AdmissionsWorkspace"),
    () => import("@/pages/campus/BatchesStaffWorkspaces"),
    () => import("@/pages/campus/FinanceWorkspace"),
    () => import("@/pages/campus/HostelWorkspace"),
    () => import("@/pages/campus/PeopleWorkspace"),
    () => import("@/pages/campus/ResourcesAdministrationWorkspaces"),
    () => import("@/pages/campus/StudentPortalPages"),
    () => import("@/pages/campus/TeacherPortalPages"),
    () => import("@/pages/campus/TransportWorkspace"),
    () => import("@/pages/campus/CampusRoleDashboard"),
  ];

  // Two files at a time with a short pause between pairs. Starting all thirteen together (each pulls in its
  // own shared chunks) put dozens of requests on the wire in one second, which the edge rate limit refused,
  // and the page the user was actually opening lost its own chunks to the warm-up.
  const start = async () => {
    for (let i = 0; i < modules.length; i += 2) {
      await Promise.allSettled(modules.slice(i, i + 2).map((load) => load()));
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  };
  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(
      () => void start(),
      { timeout: 5000 },
    );
  } else {
    setTimeout(() => void start(), 2500);
  }
}
