/** A dialog whose content can be printed alone: a copy sits on <body> for the printer. */
import { useRef } from "react";
import { ExportButtons } from "@/lib/documents/ExportButtons";
import type { DocCode } from "@/lib/documents/types";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { GlassDialog } from "@/components/ui/dialog";
import "./report-card.css";

export function PrintDialog({ open, title, docCode, onClose, children }: { open: boolean; title: string; docCode: DocCode; onClose: () => void; children: ReactNode }) {
  const printed = useRef<HTMLDivElement>(null);
  return (
    <>
      <GlassDialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={title} size="lg">
        <div ref={printed}>{children}</div>
        <div className="mt-4 flex justify-end">
          <ExportButtons contentRef={printed} docCode={docCode} documentTitle={title} />
        </div>
      </GlassDialog>
      {open && createPortal(<div className="parent-report-print">{children}</div>, document.body)}
    </>
  );
}
