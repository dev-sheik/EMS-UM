import type {
  ProgrammeCreateInput,
  ProgrammeDetail,
  ProgrammesScreen,
  ProgrammeUpdateInput,
} from '@ems/shared';
import { api } from '../../lib/api';

export const programmesApi = {
  /** First view: the whole hierarchy plus one node's detail, in one call. */
  screen: async (selected?: number, year?: number) =>
    (await api.get<ProgrammesScreen>('/programmes/screen', { params: { ...(selected ? { selected } : {}), ...(year ? { year } : {}) } })).data,
  /** One record with the details that apply to an academic year (the newest when none is given). */
  detail: async (id: number, year?: number) =>
    (await api.get<ProgrammeDetail>(`/programmes/${id}`, { params: year ? { year } : undefined })).data,
  /** Removes the details of one academic year; that year then follows the previous version. */
  removeVersion: async (id: number, year: number) => (await api.delete<ProgrammeDetail>(`/programmes/${id}/versions/${year}`)).data,
  create: async (body: ProgrammeCreateInput) => (await api.post<ProgrammeDetail>('/programmes', body)).data,
  update: async (id: number, body: ProgrammeUpdateInput) =>
    (await api.put<ProgrammeDetail>(`/programmes/${id}`, body)).data,
  clone: async (id: number, year: number) => (await api.post<ProgrammeDetail>(`/programmes/${id}/clone`, null, { params: { year } })).data,
  /** For an academic year, gives each category of a level (or branch of a category) its own details from this record's configuration. */
  copyChildren: async (id: number, year: number) =>
    (await api.post<{ created: number; skipped: number }>(`/programmes/${id}/copy-children`, null, { params: { year } })).data,
  /** Deletes the record, or only the year's details when the record has several years. */
  remove: async (id: number, year: number) =>
    (await api.delete<{ deleted: boolean }>(`/programmes/${id}`, { params: { year } })).data,
};
