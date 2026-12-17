import { isAdmin } from './lib/auth';
import { fail } from './lib/http';
import * as admin from './routes/admin';
import * as pub from './routes/public';
import type { Handler } from './types';

interface Route { method: string; pattern: RegExp; handler: Handler; admin?: boolean }
const route = (method: string, path: string, handler: Handler, isAdminRoute = false): Route => ({
  method,
  pattern: new RegExp(`^/api${path.replace(/:id/g, '(\\d+)').replace(/:slug/g, '([a-z0-9-]+)')}/?$`),
  handler,
  admin: isAdminRoute,
});

/** The whole API surface in one table. Editor routes need the admin token. */
const routes: Route[] = [
  route('GET', '/sections', pub.listSections),
  route('GET', '/articles/:slug', pub.getArticle),
  route('GET', '/search', pub.search),
  route('GET', '/documents', pub.listDocuments),

  route('GET', '/admin/check', admin.check, true),
  route('GET', '/admin/articles', admin.listArticles, true),
  route('GET', '/admin/articles/:id', admin.getArticle, true),
  route('POST', '/admin/articles', admin.createArticle, true),
  route('PUT', '/admin/articles/:id', admin.updateArticle, true),
  route('DELETE', '/admin/articles/:id', admin.deleteArticle, true),
  route('POST', '/admin/videos', admin.createVideo, true),
  route('DELETE', '/admin/videos/:id', admin.deleteVideo, true),
  route('POST', '/admin/sections', admin.createSection, true),
  route('PUT', '/admin/sections/:id', admin.updateSection, true),
  route('DELETE', '/admin/sections/:id', admin.deleteSection, true),
];

export async function handleApi(req: Request, env: import('./types').Env): Promise<Response> {
  const url = new URL(req.url);
  let pathMatched = false;
  for (const r of routes) {
    const m = r.pattern.exec(url.pathname);
    if (!m) continue;
    pathMatched = true;
    if (r.method !== req.method) continue;
    if (r.admin && !isAdmin(req, env)) return fail(401, 'Invalid or missing admin token');
    return r.handler(req, env, m.slice(1), url);
  }
  return pathMatched ? fail(405, 'Method not allowed') : fail(404, 'Not found');
}
