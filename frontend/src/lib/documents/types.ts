import type { ProductCode } from "./documentTheme";

export type DocCode = "FIN" | "EXM" | "ATT" | "HST" | "TRN" | "ADM" | "CRT" | "SYL" | "REP";

export interface DocumentRequest {
  docCode: DocCode;
  documentTitle: string;
  sourceEntityType?: string;
  sourceEntityId?: string;
}

/** Issued by the backend. The browser never chooses the name, role or report ID. */
export interface DocumentProvenance {
  reportId: string;
  product: ProductCode;
  documentTitle: string;
  institutionName: string | null;
  generatedBy: { name: string; identifier: string; role: string; rawRole: string };
  generatedAt: string;
  verifyUrl: string;
  qrDataUrl: string;
}

export interface DocTable {
  columns: string[];
  rows: string[][];
}

export interface DocContent {
  paragraphs?: string[];
  meta?: [string, string][];
  tables?: DocTable[];
  callout?: string;
}
