import type { LookupOption, StaffDetail, StaffInput, StaffScreen } from '@ems/shared';
import { api } from '../../lib/api';

export const staffApi = {
  /** First view: the whole list, the pick-lists and one person's detail, in one call. */
  screen: async () => (await api.get<StaffScreen>('/staff/screen')).data,
  /** Choosing another person is one more call. */
  detail: async (id: number) => (await api.get<StaffDetail>(`/staff/${id}`)).data,
  create: async (body: StaffInput) => (await api.post<StaffDetail>('/staff', body)).data,
  update: async (id: number, body: StaffInput) => (await api.put<StaffDetail>(`/staff/${id}`, body)).data,
  remove: async (id: number) => {
    await api.delete(`/staff/${id}`);
  },
  addBoard: async (name: string) => (await api.post<LookupOption>('/staff/boards', { name })).data,
  addDepartment: async (name: string) => (await api.post<LookupOption>('/staff/departments', { name })).data,
};
