import type {
  CurrentExam,
  RateRow,
  SettingsScope,
  SettingsScreenResponse,
  SettingValue,
} from '@ems/shared';
import { api } from '../../lib/api';

export const settingsApi = (scope: SettingsScope) => ({
  /** First view: every group's values plus the rates or the current exam, in one call. */
  screen: async () => (await api.get<SettingsScreenResponse>(`/settings/${scope}`)).data,

  saveGroup: async (groupId: string, values: Record<string, SettingValue>) =>
    (await api.put<{ values: Record<string, SettingValue> }>(`/settings/${scope}/groups/${groupId}`, { values }))
      .data.values,

  saveRates: async (rates: RateRow[]) =>
    (
      await api.put<{ rates: RateRow[] }>(`/settings/${scope}/rates`, {
        rates: rates.map(({ dutyKey, claimHalfDay, claimFullDay, claimPerUnit, daHalfDay, daFullDay }) => ({
          dutyKey, claimHalfDay, claimFullDay, claimPerUnit, daHalfDay, daFullDay,
        })),
      })
    ).data.rates,

  saveCurrentExam: async (body: CurrentExam) =>
    (await api.put<{ currentExam: CurrentExam }>('/settings/exam/current-exam', body)).data.currentExam,
});
