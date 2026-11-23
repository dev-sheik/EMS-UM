import type {
  AddableSubjects,
  NominalRollData,
  NominalRollFilter,
  NominalRollOptions,
  NominalRollPrintData,
  NominalRollSaveInput,
  NominalRollScreen,
  RollSubjectChange,
} from '@ems/shared';
import { api } from '../../lib/api';

const params = (f: NominalRollFilter) => ({
  ...(f.cycleId !== null && { cycleId: f.cycleId }),
  ...(f.batchYear !== null && { batchYear: f.batchYear }),
  ...(f.branchId !== null && { branchId: f.branchId }),
});

export const nominalRollApi = {
  /** First view: filter choices plus the saved roll for the starting filter, in one call. */
  screen: async () => (await api.get<NominalRollScreen>('/nominal-roll/screen')).data,
  /** When a filter changes: one call for that cycle, batch and branch's saved roll. */
  load: async (f: NominalRollFilter) => (await api.get<NominalRollData>('/nominal-roll', { params: params(f) })).data,
  /** Builds a roll without saving it. */
  auto: async (f: NominalRollFilter) => (await api.post<NominalRollData>('/nominal-roll/auto', null, { params: params(f) })).data,
  /** The stored roll as an Excel file: "grid" (Export #1, papers in columns) or "list" (Export #2, with the fees). */
  exportFile: async (f: NominalRollFilter, format: 'grid' | 'list') =>
    (await api.get<Blob>('/nominal-roll/export', { params: { ...params(f), format }, responseType: 'blob' })).data,
  /** The institution heading and the students' photos, for printing. */
  print: async (f: NominalRollFilter) => (await api.get<NominalRollPrintData>('/nominal-roll/print', { params: params(f) })).data,
  /** Subjects of a student's earlier semesters, to add for improvement. */
  addable: async (cycleId: number, studentId: number) => (await api.get<AddableSubjects>('/nominal-roll/addable', { params: { cycleId, studentId } })).data,
  /** A student's active subject changes in the cycle. */
  changes: async (cycleId: number, studentId: number) => (await api.get<RollSubjectChange[]>('/nominal-roll/changes', { params: { cycleId, studentId } })).data,
  cancelChanges: async (ids: number[]) => (await api.post<{ cancelled: number }>('/nominal-roll/changes/cancel', { ids })).data,
  saveOptions: async (body: NominalRollOptions) => (await api.put<NominalRollOptions>('/nominal-roll/options', body)).data,
  /** One call saves the whole roll. */
  save: async (body: NominalRollSaveInput) => (await api.put<NominalRollData>('/nominal-roll', body)).data,
};
