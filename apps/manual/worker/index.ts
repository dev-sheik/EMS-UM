/**
 * EMS User Manual: Cloudflare Worker entry.
 * /api/*  -> router (D1 database); everything else -> the built React app.
 */
import { handleApi } from './router';
import { fail } from './lib/http';
import type { Env } from './types';

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      try {
        return await handleApi(req, env);
      } catch (e) {
        console.error(e);
        return fail(500, 'Server error');
      }
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
