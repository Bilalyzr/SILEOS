/** Tab 2 — Faculty Library: loans, catalogue search / reservation, my reservations. */
import { useQuery } from "@tanstack/react-query";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { LoansTable } from "./LoansTable";
import { fetchLibrary, keys } from "./resources-api";
import { ReservationsList } from "./ReservationsList";
import { ReserveSection } from "./ReserveSection";

export function LibraryTab({ iid }: { iid: number }) {
  const lib = useQuery({ queryKey: keys.library(iid), queryFn: () => fetchLibrary(iid) });
  if (lib.isLoading) return <CampusOsLoading label="Loading your library account" />;
  if (lib.isError) return <CampusOsError message={errorMessage(lib.error, "Your library account could not be loaded.")} retry={() => void lib.refetch()} />;
  return (
    <div className="space-y-6">
      <LoansTable loans={lib.data?.loans ?? []} />
      <ReserveSection iid={iid} />
      <ReservationsList iid={iid} reservations={lib.data?.reservations ?? []} />
    </div>
  );
}
