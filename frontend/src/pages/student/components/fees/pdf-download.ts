/** Authenticated PDF download: the endpoints need the bearer token, so a plain link would 401. */
import { reportName } from "@/lib/documents/reportName"
import { api } from "@/api/axios";

function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

async function blobMessage(error: unknown, fallback: string): Promise<string> {
  const data = (error as { response?: { data?: unknown } } | null)?.response?.data;
  try {
    if (data instanceof Blob) {
      const parsed = JSON.parse(await readText(data)) as { detail?: unknown };
      if (typeof parsed.detail === "string" && parsed.detail) return parsed.detail;
    } else if (data && typeof data === "object") {
      const detail = (data as { detail?: unknown }).detail;
      if (typeof detail === "string" && detail) return detail;
    }
  } catch {
    /* fall through to the generic message */
  }
  return fallback;
}

/** Fetches a PDF as a blob and opens it in a new tab (falls back to a download). Returns an error message or null. */
export async function openPdf(path: string, filename: string): Promise<string | null> {
  try {
    const res = await api.get<Blob>(path, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    const win = window.open(url, "_blank", "noopener");
    if (!win) {
      const a = document.createElement("a");
      a.href = url;
      a.download = reportName(res.data, filename);
      a.click();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return null;
  } catch (error) {
    return blobMessage(error, "The document could not be generated right now. Please try again.");
  }
}
