/** One campus's official profile. Saving always sends the whole profile, branches included. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import type { InstitutionProfile } from "@/types/governance";
import { errorText } from "../people-access/shared";

export function useProfile(id: number) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["gov", "profile", id], queryFn: () => governanceApi.institutionProfile(id) });

  const save = async (profile: InstitutionProfile, done: string): Promise<boolean> => {
    const { institutionId: _ignored, ...body } = profile;
    try {
      client.setQueryData(["gov", "profile", id], await governanceApi.saveInstitutionProfile(body, id));
      await client.invalidateQueries({ queryKey: ["people-access", "institutions"] });
      toast.success(done);
      return true;
    } catch (error) {
      toast.error(errorText(error, "The profile could not be saved."));
      return false;
    }
  };

  return { query, save };
}
