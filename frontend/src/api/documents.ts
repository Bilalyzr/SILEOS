import { api } from "@/api/axios";
import type { DocumentProvenance, DocumentRequest } from "@/lib/documents/types";

export interface Verification {
  valid: boolean;
  reportId?: string;
  product?: "CAMPUS_OS" | "SASHALMS";
  documentTitle?: string;
  format?: "PDF" | "DOCX";
  origin?: "SERVER" | "CLIENT";
  institutionName?: string | null;
  generatedByName?: string;
  generatedByRole?: string;
  generatedAt?: string;
}

export const documentsApi = {
  issueMeta: async (request: DocumentRequest, format: "PDF" | "DOCX") =>
    (await api.post<DocumentProvenance>("/documents/issue-meta", { ...request, format })).data,
  verify: async (reportId: string) =>
    (await api.get<Verification>(`/documents/verify/${encodeURIComponent(reportId)}`)).data,
};
