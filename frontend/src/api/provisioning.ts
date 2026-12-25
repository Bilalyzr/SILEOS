/** Institution creation wizard client: /api/v1/superadmin/institutions. Superadmin only. */
import { api } from "./axios";
import type {
  CustomFieldDef, CustomFieldInput, ExistingAdmin, ProvisionPayload, ProvisionResponse, ProvisioningConfig,
} from "@/components/institutions/create/types";

const ROOT = "/superadmin/institutions";
const data = <T>(request: Promise<{ data: T }>) => request.then((r) => r.data);

export interface InstitutionAttributes {
  institutionId: number; type: string; customAttributes: Record<string, string | number | boolean>; definitions: CustomFieldDef[];
}

export const provisioningApi = {
  config: () => data(api.get<ProvisioningConfig>(`${ROOT}/provisioning-config`)),
  checkSlug: (slug: string) => data(api.get<{ slug: string; valid: boolean; available: boolean }>(`${ROOT}/check-slug`, { params: { slug } })),
  ownerCandidates: (q: string) => data(api.get<ExistingAdmin[]>(`${ROOT}/owner-candidates`, { params: { q } })),
  create: (body: ProvisionPayload) => data(api.post<ProvisionResponse>(ROOT, body)),
  addField: (body: CustomFieldInput) => data(api.post<CustomFieldDef>(`${ROOT}/custom-fields`, body)),
  updateField: (id: number, body: Partial<CustomFieldInput> & { position?: number }) => data(api.patch<CustomFieldDef>(`${ROOT}/custom-fields/${id}`, body)),
  archiveField: (id: number) => data(api.delete<CustomFieldDef>(`${ROOT}/custom-fields/${id}`)),
  attributes: (id: number) => data(api.get<InstitutionAttributes>(`${ROOT}/${id}/custom-attributes`)),
  saveAttributes: (id: number, customAttributes: Record<string, string | number | boolean>) =>
    data(api.put<InstitutionAttributes>(`${ROOT}/${id}/custom-attributes`, { customAttributes })),
};
