import type { ApplicationFilter, ApplicationsData, ApplicationsScreen } from '@ems/shared';
import { api } from '../../lib/api';

const params = (f: ApplicationFilter) => ({
  ...(f.cycleId !== null && { cycleId: f.cycleId }),
  ...(f.batchYear !== null && { batchYear: f.batchYear }),
  ...(f.branchId !== null && { branchId: f.branchId }),
  kind: f.kind,
});

export const applicationsApi = {
  /** First view: the filter choices and the forms for the starting filter, in one call. */
  screen: async () => (await api.get<ApplicationsScreen>('/exam-applications/screen')).data,
  /** When a filter changes: one call for that filter's forms. */
  forms: async (f: ApplicationFilter) => (await api.get<ApplicationsData>('/exam-applications', { params: params(f) })).data,
  /** Student photos as data URLs, loaded after the forms because they are bigger. */
  photos: async (f: ApplicationFilter) => (await api.get<Record<number, string>>('/exam-applications/photos', { params: params(f) })).data,
};
