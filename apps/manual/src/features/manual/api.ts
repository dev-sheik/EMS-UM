import { http } from '@/lib/http';
import type { ReferenceDocument, Article, ArticleLink, Section } from '@shared/types';

export const manualApi = {
  sections: () => http<Section[]>('sections'),
  article: (slug: string) => http<Article>(`articles/${encodeURIComponent(slug)}`),
  documents: () => http<ReferenceDocument[]>('documents'),
  search: (q: string) => http<ArticleLink[]>(`search?q=${encodeURIComponent(q)}`),
};
