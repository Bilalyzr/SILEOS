/**
 * DetailDrawer: right-side slide-over for row/record details. Built on the
 * GlassDialog styling with a drawer frame (no centered halo).
 */
import * as React from "react";
import { X } from "lucide-react";

export interface DetailDrawerProps {
  open: boolean;
  title: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  /** Optional footer actions (buttons) pinned to the bottom. */
  footer?: React.ReactNode;
  /** Wider panel (max-w-3xl) for workspaces such as grading. */
  wide?: boolean;
}

export function DetailDrawer({ open, title, onClose, children, footer, wide = false }: DetailDrawerProps) {
  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`}
      data-testid="detail-drawer"
    >
      {/* scrim */}
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-ink-950/50 transition-opacity ${open ? "opacity-100" : "opacity-0"}`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : "Details"}
        className={`absolute right-0 top-0 flex h-full w-full ${wide ? "max-w-3xl" : "max-w-md"} flex-col border-l border-ink-900/10 bg-limestone-50 shadow-lift transition-transform duration-300 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <header className="flex items-start justify-between gap-3 border-b border-ink-900/10 px-5 py-4">
          <h2 className="text-base font-semibold text-ink-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1 text-ink-500 transition-colors hover:bg-ink-900/5 hover:text-ink-900"
          >
            <X size={18} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <footer className="flex items-center justify-end gap-2 border-t border-ink-900/10 px-5 py-3">
            {footer}
          </footer>
        ) : null}
      </aside>
    </div>
  );
}
