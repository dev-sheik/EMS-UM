import { http } from '@/lib/http';
import type { Article, ArticleLink, Section } from '@shared/types';

export const manualApi = {
  sections: () => http<Section[]>('sections'),
  article: (slug: string) => http<Article>(`articles/${encodeURIComponent(slug)}`),
  search: (q: string) => http<ArticleLink[]>(`search?q=${encodeURIComponent(q)}`),
};
