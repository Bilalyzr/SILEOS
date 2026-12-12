import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import toast from "react-hot-toast";
import { ChevronDown, Download } from "lucide-react";
import { openBlob } from "@/api/campus-exams";
import { REPORT_FORMATS, type ReportFormat } from "@/api/report-format";
import { Button } from "@/components/ui/button";
import { errorMessage } from "./CampusOsPrimitives";

const readText = (blob: Blob) =>
  typeof blob.text === "function"
    ? blob.text()
    : new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      });

/**
 * Download one report as CSV, Excel or PDF. The page says how to fetch it; the server decides who
 * may, and its refusal (or "too many rows for Excel, choose CSV") is shown as a message.
 */
export function CampusExportMenu({
  label = "Export",
  filename,
  fetch,
  formats = REPORT_FORMATS.map((f) => f.value),
  size = "default",
  icon,
}: {
  label?: string;
  /** File name without its extension; the format adds it. */
  filename: string;
  fetch: (format: ReportFormat) => Promise<Blob>;
  formats?: ReportFormat[];
  size?: "sm" | "default";
  icon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function run(format: ReportFormat) {
    setOpen(false);
    setBusy(true);
    fetch(format)
      .then((blob) => openBlob(blob, `${filename}.${format}`))
      .catch(async (cause) => {
        // A refused download arrives as a blob; read the server's reason out of it.
        const body = (cause as { response?: { data?: unknown } })?.response?.data;
        if (body instanceof Blob) {
          try {
            const parsed = JSON.parse(await readText(body)) as { detail?: string };
            if (parsed.detail) return void toast.error(parsed.detail);
          } catch {
            /* not JSON: fall through */
          }
        }
        toast.error(errorMessage(cause, "The report couldn’t be downloaded."));
      })
      .finally(() => setBusy(false));
  }

  return (
    <div className="campus-export" ref={box}>
      <Button
        type="button"
        size={size}
        variant="outline"
        leftIcon={icon ?? <Download size={14} />}
        rightIcon={<ChevronDown size={14} aria-hidden="true" />}
        loading={busy}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </Button>
      {open && (
        <ul className="campus-export-menu" role="menu" aria-label={`${label} as`}>
          {REPORT_FORMATS.filter((f) => formats.includes(f.value)).map((f) => (
            <li key={f.value} role="none">
              <button type="button" role="menuitem" onClick={() => run(f.value)}>
                {f.label} <small>.{f.value}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
