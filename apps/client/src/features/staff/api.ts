import type { LookupOption, StaffDetail, StaffImportResult, StaffInput, StaffScreen, SubjectOption } from '@ems/shared';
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
  /** Checks (dryRun) or saves an uploaded staff list. Nothing is saved when any row has an error, unless skipInvalid is set. */
  importFile: async (file: File, dryRun: boolean, skipInvalid = false) => {
    const body = new FormData();
    body.append('file', file);
    return (await api.post<StaffImportResult>('/staff/import', body, { params: { dryRun, skipInvalid } })).data;
  },
  importTemplate: async () => (await api.get<Blob>('/staff/import/template', { responseType: 'blob' })).data,
  /** Every staff member as an Excel workbook. */
  exportFile: async () => (await api.get<Blob>('/staff/export', { responseType: 'blob' })).data,
  /** Subjects of one year and course, to pick from when giving someone subjects to handle. */
  subjectOptions: async (year: number, branchId: number) =>
    (await api.get<SubjectOption[]>('/staff/subject-options', { params: { year, branchId } })).data,
  addBoard: async (name: string) => (await api.post<LookupOption>('/staff/boards', { name })).data,
  addDepartment: async (name: string) => (await api.post<LookupOption>('/staff/departments', { name })).data,
};
