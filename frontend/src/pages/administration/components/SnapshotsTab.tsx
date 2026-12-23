/** Manual database snapshots. Each file holds the whole Campus database. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import type { BackupSnapshot } from "@/types/governance";
import { errorText, when } from "../people-access/shared";
import { CARD, Pill, saveBlob } from "./ui";

export function SnapshotsTab() {
  const client = useQueryClient();
  const list = useQuery({ queryKey: ["gov", "backups"], queryFn: governanceApi.backups,
    refetchInterval: (query) => (query.state.data?.some((s) => s.status === "RUNNING") ? 3000 : false) });
  const [asking, setAsking] = React.useState<BackupSnapshot | null>(null);

  const create = async () => {
    try { await governanceApi.createBackup(); toast.success("Snapshot started"); await client.invalidateQueries({ queryKey: ["gov", "backups"] }); }
    catch (error) { toast.error(errorText(error, "The snapshot could not be started.")); }
  };
  const download = async (snapshot: BackupSnapshot) => {
    setAsking(null);
    try { saveBlob(await governanceApi.downloadBackup(snapshot.id), `campus-snapshot-${snapshot.id}.sql.gz`); }
    catch (error) { toast.error(errorText(error, "The download failed.")); }
  };

  const columns: DataTableColumn<BackupSnapshot>[] = [
    { key: "createdAt", header: "Timestamp", render: (s) => <span className="tabular-nums text-xs">{when(s.createdAt, "—")}</span> },
    { key: "createdBy", header: "Created by" },
    { key: "sizeMb", header: "Size (MB)", render: (s) => <span className="tabular-nums">{s.downloadable ? s.sizeMb : "—"}</span> },
    { key: "status", header: "Status", render: (s) => <Pill tone={s.status === "COMPLETED" ? "good" : s.status === "FAILED" ? "bad" : "warn"}>{s.status.toLowerCase()}</Pill> },
    { key: "download", header: "", render: (s) => (s.downloadable ? <Button type="button" variant="outline" onClick={() => setAsking(s)}>Download Export</Button> : null) },
  ];

  return (
    <div className="space-y-3">
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 text-sm`}>
        <p className="max-w-2xl text-ink-700">Scheduled backups run on the server itself and their status is not visible to Campus OS. Manual snapshots are listed here; the newest five files are kept.</p>
        <Button type="button" onClick={() => void create()}>Create Manual Snapshot</Button>
      </div>
      {list.isError ? <p role="alert" className="text-sm text-red-600">{errorText(list.error, "Snapshots could not be loaded.")}</p> : (
        <DataTable<BackupSnapshot> rows={list.data ?? []} columns={columns} loading={list.isLoading} rowKey={(s) => s.id} searchKeys={[]} emptyTitle="No snapshots yet" />
      )}
      <ConfirmModal open={!!asking} title="Download the whole database?" danger confirmLabel="Download"
        message="This file holds every Campus record, including personal data and password hashes. Store it securely. The download is recorded in the audit log."
        onConfirm={() => asking && void download(asking)} onCancel={() => setAsking(null)} />
    </div>
  );
}
