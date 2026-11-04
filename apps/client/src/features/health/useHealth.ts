import { useQuery } from '@tanstack/react-query';
import { healthResponseSchema, type HealthResponse } from '@ems/shared';
import { api } from '../../lib/api';

export function useHealth() {
  return useQuery<HealthResponse>({
    queryKey: ['health'],
    queryFn: async () => healthResponseSchema.parse((await api.get('/health')).data),
  });
}
