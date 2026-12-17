import { articleInputSchema, sectionInputSchema, videoInputSchema } from '@shared/schemas';
import { fail, isUniqueError, json, parseBody } from '../lib/http';
import { queries } from '../db/queries';
import type { Handler } from '../types';

const id = (p: string[]) => Number(p[0]);
const saveError = (e: unknown) => (isUniqueError(e) ? fail(409, 'That slug is already used') : fail(500, 'Could not save'));

export const check: Handler = async () => json({ ok: true });

export const listArticles: Handler = async (_r, env) => json(await queries.adminArticles(env.DB));

export const getArticle: Handler = async (_r, env, p) => {
  const row = await queries.adminArticle(env.DB, id(p));
  return row ? json(row) : fail(404, 'Not found');
};

export const createArticle: Handler = async (req, env) => {
  const parsed = await parseBody(req, articleInputSchema);
  if ('response' in parsed) return parsed.response;
  try { return json({ id: await queries.insertArticle(env.DB, parsed.data) }, 201); } catch (e) { return saveError(e); }
};

export const updateArticle: Handler = async (req, env, p) => {
  const parsed = await parseBody(req, articleInputSchema);
  if ('response' in parsed) return parsed.response;
  try {
    return (await queries.updateArticle(env.DB, id(p), parsed.data)) ? json({ ok: true }) : fail(404, 'Not found');
  } catch (e) { return saveError(e); }
};

export const deleteArticle: Handler = async (_r, env, p) => { await queries.deleteArticle(env.DB, id(p)); return json({ ok: true }); };

export const createVideo: Handler = async (req, env) => {
  const parsed = await parseBody(req, videoInputSchema);
  if ('response' in parsed) return parsed.response;
  try { return json({ id: await queries.insertVideo(env.DB, parsed.data) }, 201); } catch { return fail(400, 'Could not add the video (is the article still there?)'); }
};

export const deleteVideo: Handler = async (_r, env, p) => { await queries.deleteVideo(env.DB, id(p)); return json({ ok: true }); };

export const createSection: Handler = async (req, env) => {
  const parsed = await parseBody(req, sectionInputSchema);
  if ('response' in parsed) return parsed.response;
  try { return json({ id: await queries.insertSection(env.DB, parsed.data) }, 201); } catch (e) { return saveError(e); }
};

export const updateSection: Handler = async (req, env, p) => {
  const parsed = await parseBody(req, sectionInputSchema);
  if ('response' in parsed) return parsed.response;
  try {
    return (await queries.updateSection(env.DB, id(p), parsed.data)) ? json({ ok: true }) : fail(404, 'Not found');
  } catch (e) { return saveError(e); }
};

export const deleteSection: Handler = async (_r, env, p) => { await queries.deleteSection(env.DB, id(p)); return json({ ok: true }); };
