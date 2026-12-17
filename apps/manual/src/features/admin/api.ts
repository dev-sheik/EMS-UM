import { http } from '@/lib/http';
import type { AdminArticle, AdminArticleRow } from '@shared/types';
import type { ArticleInput, SectionInput, VideoInput } from '@shared/schemas';

export const adminApi = {
  check: (token: string) => http<{ ok: true }>('admin/check', { token }),
  list: (token: string) => http<AdminArticleRow[]>('admin/articles', { token }),
  get: (token: string, id: number) => http<AdminArticle>(`admin/articles/${id}`, { token }),
  create: (token: string, body: ArticleInput) => http<{ id: number }>('admin/articles', { method: 'POST', body, token }),
  update: (token: string, id: number, body: ArticleInput) => http<{ ok: true }>(`admin/articles/${id}`, { method: 'PUT', body, token }),
  remove: (token: string, id: number) => http<{ ok: true }>(`admin/articles/${id}`, { method: 'DELETE', token }),
  addVideo: (token: string, body: VideoInput) => http<{ id: number }>('admin/videos', { method: 'POST', body, token }),
  removeVideo: (token: string, id: number) => http<{ ok: true }>(`admin/videos/${id}`, { method: 'DELETE', token }),
  createSection: (token: string, body: SectionInput) => http<{ id: number }>('admin/sections', { method: 'POST', body, token }),
};
