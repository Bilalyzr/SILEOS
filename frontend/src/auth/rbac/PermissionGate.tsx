/**
 * Button-level permission gate. Wraps sensitive actions (Approve, Delete, Edit
 * Role, Publish Result, Collect Fee…) so they render only for roles holding
 * the permission. Nothing renders (or `fallback` does) otherwise.
 */
import * as React from "react";
import type { PermissionKey } from "@/config/permissions";
import { usePermission } from "./usePermission";

interface PermissionGateProps {
  children: React.ReactNode;
  permission: PermissionKey;
  /** Optional UI when the role lacks the permission (default: render nothing). */
  fallback?: React.ReactNode;
}

export function PermissionGate({ children, permission, fallback = null }: PermissionGateProps) {
  const { can } = usePermission();
  return <>{can(permission) ? children : fallback}</>;
}
