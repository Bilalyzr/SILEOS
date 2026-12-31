/** Downloads a certificate with the session attached, so the server can stamp it. */
import { api } from "@/api/axios";
import { openBlob } from "@/api/campus-exams";
import { reportName } from "./reportName";

export async function downloadCertificate(url: string): Promise<void> {
  try {
    const res = await api.get<Blob>(url.replace(/^\/api\/v1/, ""), { responseType: "blob" });
    openBlob(res.data, reportName(res.data, "certificate.pdf"));
  } catch {
    window.open(url, "_blank"); // the public link still works, unstamped
  }
}
