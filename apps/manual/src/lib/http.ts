import { env } from '@/config/env';
import type { ApiError } from '@shared/types';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string;
  signal?: AbortSignal;
}

/** The only place that calls fetch. Throws HttpError with the server's message. */
export async function http<T>(path: string, { method = 'GET', body, token, signal }: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${env.apiBase}/${path}`, { method, headers, signal, body: body === undefined ? undefined : JSON.stringify(body) });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status, (data as Partial<ApiError>).error ?? `Request failed (${res.status})`);
  return data as T;
}
