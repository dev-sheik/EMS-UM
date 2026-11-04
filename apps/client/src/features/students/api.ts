import type { LookupOption, StudentCreateInput, StudentDetail, StudentsList, StudentsScreen, StudentUpdateInput } from '@ems/shared';
import { api } from '../../lib/api';

export const studentsApi = {
  /** First view: filter choices, the students for the starting filter and the first student's detail, in one call. */
  screen: async () => (await api.get<StudentsScreen>('/students/screen')).data,
  /** When the year or branch changes: one call for that filter's students and the first one's detail. */
  list: async (year: number, branchId: number) =>
    (await api.get<StudentsList>('/students', { params: { year, branchId } })).data,
  /** Choosing another student is one call. */
  detail: async (id: number) => (await api.get<StudentDetail>(`/students/${id}`)).data,
  addPartOne: async (name: string) => (await api.post<LookupOption>('/students/part-one', { name })).data,
  create: async (body: StudentCreateInput) => (await api.post<StudentDetail>('/students', body)).data,
  update: async (id: number, body: StudentUpdateInput) => (await api.put<StudentDetail>(`/students/${id}`, body)).data,
  remove: async (id: number) => {
    await api.delete(`/students/${id}`);
  },
};
