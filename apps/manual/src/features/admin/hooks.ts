import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { manualKeys } from '@/features/manual/hooks';
import { adminApi } from './api';
import { useAdminAuth } from './auth';
import type { ArticleInput, SectionInput, VideoInput } from '@shared/schemas';

const listKey = ['admin', 'articles'] as const;

export function useAdminArticles() {
  const { token } = useAdminAuth();
  return useQuery({ queryKey: listKey, queryFn: () => adminApi.list(token) });
}

export function useAdminArticle(id: number | null) {
  const { token } = useAdminAuth();
  return useQuery({ queryKey: ['admin', 'article', id], queryFn: () => adminApi.get(token, id!), enabled: id !== null });
}

/** After any change, refresh both the editor list and the public manual. */
function useRefresh() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['admin'] }), qc.invalidateQueries({ queryKey: manualKeys.sections }), qc.invalidateQueries({ queryKey: ['article'] }), qc.invalidateQueries({ queryKey: ['search'] })]);
}

export function useSaveArticle() {
  const { token } = useAdminAuth();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: ArticleInput }) =>
      id ? adminApi.update(token, id, data).then(() => ({ id })) : adminApi.create(token, data),
    onSuccess: refresh,
  });
}

export function useDeleteArticle() {
  const { token } = useAdminAuth();
  const refresh = useRefresh();
  return useMutation({ mutationFn: (id: number) => adminApi.remove(token, id), onSuccess: refresh });
}

export function useCreateSection() {
  const { token } = useAdminAuth();
  const refresh = useRefresh();
  return useMutation({ mutationFn: (s: SectionInput) => adminApi.createSection(token, s), onSuccess: refresh });
}

export function useAddVideo() {
  const { token } = useAdminAuth();
  const refresh = useRefresh();
  return useMutation({ mutationFn: (v: VideoInput) => adminApi.addVideo(token, v), onSuccess: refresh });
}

export function useRemoveVideo() {
  const { token } = useAdminAuth();
  const refresh = useRefresh();
  return useMutation({ mutationFn: (id: number) => adminApi.removeVideo(token, id), onSuccess: refresh });
}
