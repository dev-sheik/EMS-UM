import type { Env } from '../types';

/** Constant-time comparison of the Bearer token with the ADMIN_TOKEN secret. */
export function isAdmin(req: Request, env: Env): boolean {
  const given = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const real = env.ADMIN_TOKEN ?? '';
  if (!real || given.length !== real.length) return false;
  let diff = 0;
  for (let i = 0; i < real.length; i++) diff |= given.charCodeAt(i) ^ real.charCodeAt(i);
  return diff === 0;
}
