import type { UserCreateInput, UserDetail, UsersScreen, UserUpdateInput } from '@ems/shared';
import { api } from '../../lib/api';

export { errorLines } from '../../lib/errors';

export const usersApi = {
  /** First view: list, roles and one user's detail in a single call. */
  screen: async (selected?: number) =>
    (await api.get<UsersScreen>('/users/screen', { params: selected ? { selected } : undefined })).data,
  detail: async (id: number) => (await api.get<UserDetail>(`/users/${id}`)).data,
  create: async (body: UserCreateInput) => (await api.post<UserDetail>('/users', body)).data,
  update: async (id: number, body: UserUpdateInput) => (await api.put<UserDetail>(`/users/${id}`, body)).data,
};
