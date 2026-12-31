/** Every export asks the server for a report ID first; no ID, no document. */
import { useCallback, useState } from "react";
import { toast } from "react-hot-toast";
import { documentsApi } from "@/api/documents";
import { openBlob } from "@/api/campus-exams";
import { BRAND_NAME } from "./documentTheme";
import { printWithProvenance } from "./pdf/printProvenance";
import type { DocContent, DocumentRequest } from "./types";

export const exportFilename = (reportId: string, extension: "pdf" | "docx") =>
  `${BRAND_NAME}_${reportId.split("-")[2]}_${reportId}.${extension}`;

export function useDocumentExport() {
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch {
      toast.error("Could not issue a report ID, so nothing was exported. Please try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  const exportPdf = useCallback((request: DocumentRequest, target?: Window) => run(async () => {
    printWithProvenance(await documentsApi.issueMeta(request, "PDF"), target);
  }), [run]);

  const exportDocx = useCallback((request: DocumentRequest, content: () => DocContent) => run(async () => {
    const provenance = await documentsApi.issueMeta(request, "DOCX");
    const { buildSileosDocx } = await import("./docx/buildSileosDocx");
    openBlob(await buildSileosDocx(provenance, content()), exportFilename(provenance.reportId, "docx"));
  }), [run]);

  return { busy, exportPdf, exportDocx };
}
