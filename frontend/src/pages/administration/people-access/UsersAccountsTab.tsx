/** Every Campus OS account across the seven roles. */
import { useQuery } from "@tanstack/react-query";
import { peopleAccessApi } from "@/api/people-access";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { DataTable, type DataTableFilter } from "@/components/shared/DataTable";
import { useAuthStore } from "@/store/auth";
import type { AccessAccount } from "@/types/people-access";
import { accountColumns } from "./accountColumns";
import { ACCOUNTS_KEY, errorText, ROLE_OPTIONS } from "./shared";
import { ACTION_COPY, useAccountActions } from "./useAccountActions";

const FILTERS: DataTableFilter<AccessAccount>[] = [
  { key: "role", label: "Role", options: ROLE_OPTIONS, predicate: (a, v) => a.role === v },
  { key: "status", label: "Status", options: [{ value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }], predicate: (a, v) => a.status === v },
];

export function UsersAccountsTab({ onManage }: { onManage: (account: AccessAccount) => void }) {
  const myId = useAuthStore((s) => s.user?.id);
  const accounts = useQuery({ queryKey: ACCOUNTS_KEY, queryFn: peopleAccessApi.accounts });
  const { asked, pending, ask, run, cancel } = useAccountActions();
  const copy = asked ? ACTION_COPY[asked.action] : null;

  if (accounts.isError) return <p role="alert" className="text-sm text-red-600">{errorText(accounts.error, "Accounts could not be loaded.")}</p>;

  return (
    <>
      <DataTable<AccessAccount>
        rows={accounts.data ?? []}
        columns={accountColumns({ myId: myId ? Number(myId) : undefined, onManage, onAction: ask })}
        loading={accounts.isLoading}
        rowKey={(a) => a.userId}
        searchKeys={["name", "scope"]}
        searchPlaceholder="Search name, email or campus…"
        filters={FILTERS}
        emptyTitle="No accounts match"
        exportCsv={{ filename: "campus-accounts" }}
        onRowClick={onManage}
      />
      <ConfirmModal
        open={!!asked}
        title={copy?.title ?? ""}
        message={asked && copy ? copy.message(asked.account) : ""}
        confirmLabel={copy?.confirm}
        danger={copy?.danger}
        pending={pending}
        onConfirm={() => void run()}
        onCancel={cancel}
      />
    </>
  );
}
