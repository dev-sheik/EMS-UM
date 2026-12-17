export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Secret that unlocks the editor API. Set with `wrangler secret put ADMIN_TOKEN`. */
  ADMIN_TOKEN?: string;
}
export type Handler = (req: Request, env: Env, params: string[], url: URL) => Promise<Response>;
