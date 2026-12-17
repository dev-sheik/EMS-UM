import { z } from 'zod';

export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const ARTICLE_STATUSES = ['draft', 'published'] as const;

export const sectionInputSchema = z.object({
  slug: z.string().regex(SLUG, 'Use lowercase letters, numbers and hyphens').max(80),
  title: z.string().trim().min(1, 'Title is required').max(200),
  summary: z.string().max(500).default(''),
  sort_order: z.number().int().default(0),
});

export const articleInputSchema = z.object({
  section_id: z.number().int().positive('Section is required'),
  slug: z.string().regex(SLUG, 'Use lowercase letters, numbers and hyphens').max(80),
  code: z.string().trim().max(20).nullable().transform((v) => v || null).default(null),
  title: z.string().trim().min(1, 'Title is required').max(200),
  summary: z.string().max(500).default(''),
  body: z.string().max(200_000).default(''),
  status: z.enum(ARTICLE_STATUSES).default('draft'),
  sort_order: z.number().int().default(0),
});

export type SectionInput = z.infer<typeof sectionInputSchema>;
export type ArticleInput = z.infer<typeof articleInputSchema>;

export const videoInputSchema = z.object({
  article_id: z.number().int().positive(),
  title: z.string().trim().min(1, 'Video title is required').max(200),
  description: z.string().max(500).default(''),
  // A file served with the app (/videos/x.webm) or an https link.
  url: z.string().trim().max(500).regex(/^(\/videos\/[\w.-]+|https:\/\/\S+)$/, 'Use /videos/<file> or an https link'),
  sort_order: z.number().int().default(0),
});
export type VideoInput = z.infer<typeof videoInputSchema>;
