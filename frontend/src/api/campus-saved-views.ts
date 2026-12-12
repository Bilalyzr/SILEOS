import { api } from "./axios";

export interface SavedView {
  id: number;
  page: string;
  name: string;
  /** The page's own query string, without the "?". */
  query: string;
  shared: boolean;
  mine: boolean;
}

export const savedViewsApi = {
  list: async (institutionId: number, page: string) => (await api.get<SavedView[]>(`/institutions/${institutionId}/saved-views`, { params: { page } })).data,
  create: async (institutionId: number, body: { page: string; name: string; query: string; shared: boolean }) =>
    (await api.post<SavedView>(`/institutions/${institutionId}/saved-views`, body)).data,
  remove: async (institutionId: number, id: number) => (await api.delete(`/institutions/${institutionId}/saved-views/${id}`)).data,
};
