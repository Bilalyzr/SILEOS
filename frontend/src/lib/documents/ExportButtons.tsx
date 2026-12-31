/** Print / PDF and Word buttons for a block that is already on screen. */
import type { RefObject } from "react";
import { FileText, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { domContent } from "./domContent";
import type { DocumentRequest } from "./types";
import { useDocumentExport } from "./useDocumentExport";

interface Props extends DocumentRequest {
  contentRef?: RefObject<HTMLElement>;
  label?: string;
}

export function ExportButtons({ contentRef, label = "Print / Save as PDF", ...request }: Props) {
  const { busy, exportPdf, exportDocx } = useDocumentExport();
  const word = () => exportDocx(request, () => (contentRef?.current ? domContent(contentRef.current) : {}));
  return (
    <span className="inline-flex flex-wrap gap-2 print:hidden">
      <Button size="sm" disabled={busy} onClick={() => exportPdf(request)}>
        <Printer size={14} /> {label}
      </Button>
      {contentRef && (
        <Button size="sm" variant="outline" disabled={busy} onClick={word}>
          <FileText size={14} /> Word
        </Button>
      )}
    </span>
  );
}
