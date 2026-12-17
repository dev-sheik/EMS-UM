import { useQuery } from '@tanstack/react-query';
import { manualApi } from './api';

export const manualKeys = {
  sections: ['sections'] as const,
  article: (slug: string) => ['article', slug] as const,
  documents: ['documents'] as const,
  search: (q: string) => ['search', q] as const,
};

export const useSections = () => useQuery({ queryKey: manualKeys.sections, queryFn: manualApi.sections });
export const useArticle = (slug: string) => useQuery({ queryKey: manualKeys.article(slug), queryFn: () => manualApi.article(slug) });
export const useDocuments = () => useQuery({ queryKey: manualKeys.documents, queryFn: manualApi.documents });
export const useSearch = (q: string) => useQuery({ queryKey: manualKeys.search(q), queryFn: () => manualApi.search(q), enabled: q.length >= 2 });
