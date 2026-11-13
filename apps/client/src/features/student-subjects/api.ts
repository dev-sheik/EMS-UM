import type {
  NominalRollFilter,
  RollSubject,
  StudentSubjectsList,
  StudentSubjectsSaveInput,
  StudentSubjectsScreen,
  StudentSubjectsView,
  SubjectChangeInput,
} from '@ems/shared';
import { api } from '../../lib/api';

const params = (f: NominalRollFilter) => ({
  ...(f.cycleId !== null && { cycleId: f.cycleId }),
  ...(f.batchYear !== null && { batchYear: f.batchYear }),
  ...(f.branchId !== null && { branchId: f.branchId }),
});

export const studentSubjectsApi = {
  /** First view: filter choices, the students, and the first student's subjects, in one call. */
  screen: async () => (await api.get<StudentSubjectsScreen>('/student-subjects/screen')).data,
  /** When a filter changes: one call for that batch's students and the first student's subjects. */
  list: async (f: NominalRollFilter) => (await api.get<StudentSubjectsList>('/student-subjects/list', { params: params(f) })).data,
  /** Choosing another student is one call. */
  view: async (cycleId: number, studentId: number) =>
    (await api.get<StudentSubjectsView>(`/student-subjects/student/${studentId}`, { params: { cycleId } })).data,
  save: async (studentId: number, body: StudentSubjectsSaveInput) => (await api.put<StudentSubjectsView>(`/student-subjects/student/${studentId}`, body)).data,
  /** Only called while typing in a search box. */
  search: async (cycleId: number, studentId: number, q: string) =>
    (await api.get<RollSubject[]>('/student-subjects/subject-search', { params: { cycleId, studentId, q } })).data,
  recordChange: async (body: SubjectChangeInput) => (await api.post<StudentSubjectsView>('/student-subjects/changes', body)).data,
  cancelChange: async (id: number) => (await api.post<StudentSubjectsView>(`/student-subjects/changes/${id}/cancel`)).data,
};
