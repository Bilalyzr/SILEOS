/** RBAC engine — the single import surface for permission checks and guards. */
export { usePermission, CAMPUS_LANDING_ROUTE } from "./usePermission";
export { AccessDenied } from "./AccessDenied";
export { RbacProtectedRoute as ProtectedRoute } from "./ProtectedRoute";
export { PermissionGate } from "./PermissionGate";
export { resolveLandingRoute } from "./login-redirect";
