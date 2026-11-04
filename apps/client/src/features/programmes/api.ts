import type {
  ProgrammeCreateInput,
  ProgrammeDetail,
  ProgrammesScreen,
  ProgrammeUpdateInput,
} from '@ems/shared';
import { api } from '../../lib/api';

export const programmesApi = {
  /** First view: the whole hierarchy plus one node's detail, in one call. */
  screen: async (selected?: number) =>
    (await api.get<ProgrammesScreen>('/programmes/screen', { params: selected ? { selected } : undefined })).data,
  detail: async (id: number) => (await api.get<ProgrammeDetail>(`/programmes/${id}`)).data,
  create: async (body: ProgrammeCreateInput) => (await api.post<ProgrammeDetail>('/programmes', body)).data,
  update: async (id: number, body: ProgrammeUpdateInput) =>
    (await api.put<ProgrammeDetail>(`/programmes/${id}`, body)).data,
  clone: async (id: number) => (await api.post<ProgrammeDetail>(`/programmes/${id}/clone`)).data,
  remove: async (id: number) => {
    await api.delete(`/programmes/${id}`);
  },
};
