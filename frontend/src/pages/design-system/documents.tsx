/** Preview of the SILEOS document system with live export buttons. Admins only. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ReportDocTemplate } from "@/lib/documents/pdf/ReportDocTemplate";
import { exportFilename } from "@/lib/documents/useDocumentExport";
import { printWithProvenance } from "@/lib/documents/pdf/printProvenance";
import { openBlob } from "@/api/campus-exams";
import { toast } from "react-hot-toast";
import { documentsApi } from "@/api/documents";
import type { ProductCode } from "@/lib/documents/documentTheme";
import type { DocumentProvenance } from "@/lib/documents/types";
import { useAuthStore } from "@/store/auth";
import { SAMPLE_CONTENT, SAMPLE_ROWS } from "./samples";

const ADMIN_ROLES = ["admin", "superadmin", "camp_admin", "camp_superadmin"];
const SAMPLE = { docCode: "REP" as const };
const PRODUCTS: [ProductCode, string][] = [["CAMPUS_OS", "Campus OS"], ["SASHALMS", "SashaLMS"]];

export default function DocumentDesignSystem() {
  const role = useAuthStore((state) => state.user?.role);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<DocumentProvenance | null>(null);

  if (!import.meta.env.DEV && !ADMIN_ROLES.includes(role ?? "")) {
    return <p className="p-8 text-center">This preview is for administrators.</p>;
  }
  // The ID is issued for your signed-in session; the preview only restyles the sample.
  const sample = async (product: ProductCode, name: string, format: "PDF" | "DOCX") => {
    setBusy(true);
    try {
      const request = { ...SAMPLE, documentTitle: `Sample ${name} Report` };
      const provenance = { ...(await documentsApi.issueMeta(request, format)), product };
      setPreview(provenance);
      if (format === "PDF") {
        setTimeout(() => printWithProvenance(provenance), 100);
      } else {
        const { buildSileosDocx } = await import("@/lib/documents/docx/buildSileosDocx");
        openBlob(await buildSileosDocx(provenance, SAMPLE_CONTENT), exportFilename(provenance.reportId, "docx"));
      }
    } catch {
      toast.error("Could not issue a report ID, so nothing was exported.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl space-y-4 p-4">
      <header className="print:hidden">
        <h1 className="text-xl font-bold">Document design system</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          {PRODUCTS.flatMap(([product, name]) => (["PDF", "DOCX"] as const).map((format) => (
            <Button key={product + format} disabled={busy} variant={format === "DOCX" ? "outline" : undefined}
              onClick={() => void sample(product, name, format)}>Export {name} {format}</Button>
          )))}
        </div>
      </header>
      {preview && (
        <ReportDocTemplate provenance={preview} title={preview.documentTitle} period="Academic year 2026-27"
          kpis={[["Records", "2"], ["Total", "₹43,500"]]} tables={[SAMPLE_ROWS]} />
      )}
    </main>
  );
}
