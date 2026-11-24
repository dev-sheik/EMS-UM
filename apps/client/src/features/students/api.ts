import type { RegisterCategory, RegisterSortDirection, RegisterGenerateInput, RegisterGenerateResult, RegisterPreview, RegisterSortOrder, LookupOption, StudentCreateInput, StudentImportResult, StudentDetail, StudentsList, StudentsScreen, StudentUpdateInput } from '@ems/shared';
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
  /** Checks (dryRun) or saves an uploaded student list. Nothing is saved when any row has an error, unless skipInvalid is set. */
  importFile: async (file: File, dryRun: boolean, skipInvalid = false) => {
    const body = new FormData();
    body.append('file', file);
    return (await api.post<StudentImportResult>('/students/import', body, { params: { dryRun, skipInvalid } })).data;
  },
  /** Students of a year as an Excel workbook: one branch, or (no branchId) every branch. */
  exportFile: async (year: number, branchId?: number) =>
    (await api.get<Blob>('/students/export', { params: { year, branchId }, responseType: 'blob' })).data,
  importTemplate: async () => (await api.get<Blob>('/students/import/template', { responseType: 'blob' })).data,
  /** The photo as a picture; rejects (404) when the student has none. */
  photo: async (id: number) => (await api.get<Blob>(`/students/${id}/photo`, { responseType: 'blob' })).data,
  setPhoto: async (id: number, photo: Blob) => {
    const body = new FormData();
    body.append('file', photo, 'photo.jpg');
    await api.put(`/students/${id}/photo`, body);
  },
  removePhoto: async (id: number) => {
    await api.delete(`/students/${id}/photo`);
  },
  /** What a register-number run would do; saves nothing. */
  registerPreview: async (year: number, branchId: number, sortBy: RegisterSortOrder, sortDir: RegisterSortDirection, startSerial?: number, admissionMode: RegisterCategory = 'REGULAR') =>
    (await api.get<RegisterPreview>('/students/register-numbers/preview', { params: { year, branchId, sortBy, sortDir, startSerial, admissionMode } })).data,
  registerGenerate: async (body: RegisterGenerateInput) =>
    (await api.post<RegisterGenerateResult>('/students/register-numbers/generate', body)).data,
  registerManual: async (id: number, registerNo: string) =>
    (await api.put<{ studentId: number; registerNo: string }>(`/students/${id}/register-number`, { registerNo })).data,
  remove: async (id: number) => {
    await api.delete(`/students/${id}`);
  },
};
