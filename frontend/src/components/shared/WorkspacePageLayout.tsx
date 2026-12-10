/**
 * Page frame for the Campus workspaces: eyebrow + title + subtitle, optional
 * action buttons on the right, content below. The shell (sidebar/breadcrumbs)
 * wraps it from outside.
 */
import * as React from "react";

export interface WorkspacePageLayoutProps {
  title: string;
  subtitle?: string;
  /** Right-aligned action buttons (PermissionGate-wrapped as needed). */
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function WorkspacePageLayout({
  title,
  subtitle,
  actions,
  children,
}: WorkspacePageLayoutProps) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-display-lg font-semibold tracking-tight text-ink-900">{title}</h1>
          {subtitle ? <p className="mt-1 max-w-2xl text-sm text-ink-600">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}
