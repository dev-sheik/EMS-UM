import type {
  CycleCreateInput,
  CycleRow,
  RateRow,
  SettingsScope,
  SettingsScreenResponse,
  SettingValue,
} from '@ems/shared';
import { api } from '../../lib/api';

export const settingsApi = (scope: SettingsScope) => ({
  /** First view: every group's values plus the rates or cycles table, in one call. */
  screen: async () => (await api.get<SettingsScreenResponse>(`/settings/${scope}`)).data,

  saveGroup: async (groupId: string, values: Record<string, SettingValue>) =>
    (await api.put<{ values: Record<string, SettingValue> }>(`/settings/${scope}/groups/${groupId}`, { values }))
      .data.values,

  saveRates: async (rates: RateRow[]) =>
    (
      await api.put<{ rates: RateRow[] }>(`/settings/${scope}/rates`, {
        rates: rates.map(({ dutyKey, claimHalfDay, claimFullDay, claimPerUnit, daLocal, daOutstation }) => ({
          dutyKey, claimHalfDay, claimFullDay, claimPerUnit, daLocal, daOutstation,
        })),
      })
    ).data.rates,

  createCycle: async (body: CycleCreateInput) =>
    (await api.post<{ cycles: CycleRow[] }>('/settings/exam/cycles', body)).data.cycles,

  setCurrentCycle: async (id: number) =>
    (await api.post<{ cycles: CycleRow[] }>(`/settings/exam/cycles/${id}/current`)).data.cycles,
});
