/**
 * ConfirmModal: a controlled confirm dialog for destructive/important actions.
 * For quick call-site confirms prefer the promise helpers (confirmDialog /
 * useConfirm) re-exported below — this component exists for flows that manage
 * open-state themselves.
 */
import * as React from "react";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  message?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Danger styling (red confirm button). */
  danger?: boolean;
  pending?: boolean;
  /** Keep the confirm button off until a required input inside `message` is filled. */
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  pending = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <GlassDialog open={open} onOpenChange={(o) => (!o && !pending ? onCancel() : undefined)} title={title}>
      {message ? <p className="campus-muted text-sm">{message}</p> : null}
      <div className="campus-form-actions mt-4 flex items-center justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          onClick={onConfirm}
          disabled={pending || confirmDisabled}
          className={danger ? "bg-red-600 hover:bg-red-700" : undefined}
        >
          {confirmLabel}
        </Button>
      </div>
    </GlassDialog>
  );
}

export { confirmDialog, promptDialog, useConfirm } from "@/components/ui/confirm";
