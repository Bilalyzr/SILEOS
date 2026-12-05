import toast from "react-hot-toast";
import { useState } from "react";
import type { ReactNode } from "react";
import { openBlob } from "@/api/campus-exams";
import { Button } from "@/components/ui/button";
import { errorMessage } from "./CampusOsPrimitives";

/** Downloads one report (CSV or PDF). The server decides who may; a refusal shows as a message. */
export function ReportButton({
  label,
  filename,
  fetch,
  size = "default",
  variant = "outline",
  icon,
}: {
  label: string;
  filename: string;
  fetch: () => Promise<Blob>;
  size?: "sm" | "default";
  variant?: "outline" | "ghost";
  icon?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      leftIcon={icon}
      loading={busy}
      onClick={() => {
        setBusy(true);
        fetch()
          .then((blob) => openBlob(blob, filename))
          .catch((cause) => toast.error(errorMessage(cause, "The report couldn’t be downloaded.")))
          .finally(() => setBusy(false));
      }}
    >
      {label}
    </Button>
  );
}
