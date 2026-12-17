import type { ZodType } from 'zod';

export const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const fail = (status: number, error: string, issues?: string[]): Response => json({ error, issues }, status);

/** Parses a JSON body with a Zod schema; returns either the data or a ready 400 response. */
export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<{ data: T } | { response: Response }> {
  const raw: unknown = await req.json().catch(() => null);
  const result = schema.safeParse(raw);
  if (result.success) return { data: result.data };
  const issues = result.error.issues.map((i) => i.message);
  return { response: fail(400, issues[0] ?? 'Invalid request', issues) };
}

export const isUniqueError = (e: unknown) => /UNIQUE/i.test(String(e));
