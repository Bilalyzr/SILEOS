/** A dialog whose content can be printed alone: a copy sits on <body> for the printer. */
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import "./report-card.css";

export function PrintDialog({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <GlassDialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={title} size="lg">
        {children}
        <div className="mt-4 flex justify-end">
          <Button onClick={() => window.print()}>Print / Save as PDF</Button>
        </div>
      </GlassDialog>
      {open && createPortal(<div className="parent-report-print">{children}</div>, document.body)}
    </>
  );
}
