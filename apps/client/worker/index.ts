/**
 * Cloudflare Worker entry for the EMS client.
 * - /api/*  → proxied to the NestJS backend (BACKEND_URL), same origin for the browser.
 * - anything else → static assets from dist/ (SPA fallback is configured in wrangler.toml).
 */
interface Env {
  BACKEND_URL: string;
  R2_Public_URL: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const target = new URL(url.pathname + url.search, env.BACKEND_URL);
      const upstream = new Request(target, request);

      // Pass the browser's real address on for the sign-in address restrictions.
      const clientIp = request.headers.get('CF-Connecting-IP');
      if (clientIp) upstream.headers.set('X-Forwarded-For', clientIp);
      upstream.headers.set('X-Forwarded-Proto', 'https');
      upstream.headers.set('X-Forwarded-Host', url.host);

      return fetch(upstream, { redirect: 'manual' });
    }

    return env.ASSETS.fetch(request);
  },
};
