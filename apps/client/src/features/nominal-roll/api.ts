import type { NominalRollData, NominalRollFilter, NominalRollSaveInput, NominalRollScreen } from '@ems/shared';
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
  /** One call saves the whole roll. */
  save: async (body: NominalRollSaveInput) => (await api.put<NominalRollData>('/nominal-roll', body)).data,
};
