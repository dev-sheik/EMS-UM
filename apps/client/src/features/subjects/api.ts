import type {
  LookupOption,
  SubjectCreateInput,
  SubjectImportResult,
  SubjectMigrateInput,
  SubjectMigrateResult,
  SubjectRecord,
  SubjectsList,
  SubjectsScreen,
  SubjectUpdateInput,
} from '@ems/shared';
import { api } from '../../lib/api';

export const subjectsApi = {
  /** First view: filter choices plus the subjects for the starting filter, in one call. */
  screen: async () => (await api.get<SubjectsScreen>('/subjects/screen')).data,
  /** When the year or branch changes: one call for that filter's subjects. */
  list: async (year: number, branchId: number) =>
    (await api.get<SubjectsList>('/subjects', { params: { year, branchId } })).data,
  addBoard: async (name: string) => (await api.post<LookupOption>('/subjects/boards', { name })).data,
  addDepartment: async (name: string) => (await api.post<LookupOption>('/subjects/departments', { name })).data,
  create: async (body: SubjectCreateInput) => (await api.post<SubjectRecord>('/subjects', body)).data,
  update: async (id: number, body: SubjectUpdateInput) => (await api.put<SubjectRecord>(`/subjects/${id}`, body)).data,
  clone: async (id: number) => (await api.post<SubjectRecord>(`/subjects/${id}/clone`)).data,
  /** Checks (dryRun) or saves an uploaded course list. Nothing is saved when any row has an error, unless skipInvalid is set. */
  importFile: async (file: File, dryRun: boolean, skipInvalid = false) => {
    const body = new FormData();
    body.append('file', file);
    return (await api.post<SubjectImportResult>('/subjects/import', body, { params: { dryRun, skipInvalid } })).data;
  },
  /** Carries chosen subjects over to another year / course under new codes. Nothing is saved if any row has a problem. */
  migrate: async (body: SubjectMigrateInput) => (await api.post<SubjectMigrateResult>('/subjects/migrate', body)).data,
  /** Subjects of a year as an Excel workbook: one branch, or (no branchId) every branch. */
  exportFile: async (year: number, branchId?: number) =>
    (await api.get<Blob>('/subjects/export', { params: { year, branchId }, responseType: 'blob' })).data,
  importTemplate: async () => (await api.get<Blob>('/subjects/import/template', { responseType: 'blob' })).data,
  remove: async (id: number) => {
    await api.delete(`/subjects/${id}`);
  },
};
