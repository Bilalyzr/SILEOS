/** The server names stamped reports; the axios interceptor keeps that name on the blob. */
export type NamedBlob = Blob & { reportFilename?: string };

export function reportName(blob: unknown, fallback: string): string {
  return (blob as NamedBlob | undefined)?.reportFilename ?? fallback;
}

export function rememberReportName(data: unknown, headers: Record<string, unknown>): void {
  const id = headers["x-report-id"];
  const name = /filename="([^"]+)"/.exec(String(headers["content-disposition"] ?? ""))?.[1];
  if (typeof id === "string" && name && data instanceof Blob) (data as NamedBlob).reportFilename = name;
}
