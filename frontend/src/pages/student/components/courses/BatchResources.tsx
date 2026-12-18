/** Files shared with the student's batch, from GET /resources (institution-wide or batch-specific). */
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { api } from "@/api/axios";
import { EmptyState, fmtDate, QueryBoundary } from "../academics/student-ui";
import { DownloadButton } from "./DownloadButton";

interface Resource {
  id: number;
  title: string;
  filename: string;
  batch_id: number | null;
  created_at: string | null;
}

export function BatchResources({ institutionId }: { institutionId: number }) {
  const query = useQuery({
    queryKey: ["student-resources", institutionId],
    queryFn: () => api.get<Resource[]>(`/institutions/${institutionId}/resources`).then((r) => (Array.isArray(r.data) ? r.data : [])),
  });
  const rows = query.data ?? [];
  return (
    <QueryBoundary query={query} label="shared resources">
      {rows.length === 0 ? (
        <EmptyState icon={<FileText size={40} />} text="No files have been shared with your batch yet." />
      ) : (
        <ul className="divide-y divide-ink-900/10 overflow-hidden rounded-lg border border-ink-900/10 bg-white">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-ink-900">{r.title}</p>
                <p className="text-xs text-ink-500">{r.batch_id ? "Your batch" : "Whole campus"} · Shared {fmtDate(r.created_at)}</p>
              </div>
              <DownloadButton institutionId={institutionId} resourceId={r.id} filename={r.filename || r.title} />
            </li>
          ))}
        </ul>
      )}
    </QueryBoundary>
  );
}
