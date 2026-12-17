import type { ArticleInput } from './schemas';

export interface ArticleLink {
  id: number;
  section_id: number;
  slug: string;
  code: string | null;
  title: string;
  summary: string;
}

export interface Section {
  id: number;
  slug: string;
  title: string;
  summary: string;
  sort_order: number;
  articles: ArticleLink[];
}

export interface ArticleVideo {
  id: number;
  title: string;
  description: string;
  url: string;
  sort_order: number;
}

export interface Article {
  slug: string;
  code: string | null;
  title: string;
  summary: string;
  body: string;
  updated_at: string;
  section_slug: string;
  section_title: string;
  videos: ArticleVideo[];
}

export interface AdminArticle extends ArticleInput {
  id: number;
  updated_at: string;
  videos: ArticleVideo[];
}
export type AdminArticleRow = Omit<AdminArticle, 'summary' | 'body'>;

export interface ApiError {
  error: string;
  issues?: string[];
}

/** A printout EMS makes, with the client's original beside it (when one has been added). */
export interface ReferenceDocument {
  id: number;
  slug: string;
  title: string;
  module: string;
  description: string;
  generated_url: string | null;
  client_url: string | null;
  sort_order: number;
}
