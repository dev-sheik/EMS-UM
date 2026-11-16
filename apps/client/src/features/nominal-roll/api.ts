import type { NominalRollData, NominalRollFilter, NominalRollSaveInput, NominalRollScreen, RollImportResult } from '@ems/shared';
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
  /** The stored roll as an Excel file. */
  exportFile: async (f: NominalRollFilter) => (await api.get<Blob>('/nominal-roll/export', { params: params(f), responseType: 'blob' })).data,
  /** Checks (dryRun) or adds the arrear and improvement subjects in an uploaded workbook. */
  importFile: async (file: File, f: NominalRollFilter, dryRun: boolean, skipInvalid: boolean) => {
    const body = new FormData();
    body.append('file', file);
    return (await api.post<RollImportResult>('/nominal-roll/import', body, { params: { ...params(f), dryRun, skipInvalid } })).data;
  },
  importTemplate: async () => (await api.get<Blob>('/nominal-roll/import/template', { responseType: 'blob' })).data,
  /** One call saves the whole roll. */
  save: async (body: NominalRollSaveInput) => (await api.put<NominalRollData>('/nominal-roll', body)).data,
};
