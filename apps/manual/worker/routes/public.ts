import { fail, json } from '../lib/http';
import { queries } from '../db/queries';
import type { Handler } from '../types';

export const listSections: Handler = async (_req, env) => json(await queries.sectionsWithArticles(env.DB));

export const getArticle: Handler = async (_req, env, [slug]) => {
  const row = await queries.publishedArticle(env.DB, slug ?? '');
  return row ? json(row) : fail(404, 'Article not found');
};

export const search: Handler = async (_req, env, _p, url) => {
  const term = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
  return json(term.length < 2 ? [] : await queries.search(env.DB, term));
};

export const listDocuments: Handler = async (_req, env) => json(await queries.referenceDocuments(env.DB));
