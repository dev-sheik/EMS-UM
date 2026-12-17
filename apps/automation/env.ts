import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The browser tests use their own ports and their own database, never the development ones. */
export const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 4100);
export const CLIENT_PORT = Number(process.env.E2E_CLIENT_PORT ?? 5174);
export const BASE_URL = `http://localhost:${CLIENT_PORT}`;
export const ADMIN_LOGIN = 'admin';
export const ADMIN_PASSWORD = 'E2e-admin-password-1';
export const READER_LOGIN = 'e2e_reader';
export const READER_PASSWORD = 'E2e-reader-password-1';
export const JWT_SECRET = 'e2e-only-secret-not-used-anywhere-else-0123456789';

/** Reads KEY=value pairs from the repository's .env, when it exists (CI sets real variables instead). */
function rootEnv(): Record<string, string> {
  try {
    const text = readFileSync(resolve(import.meta.dirname, '../../.env'), 'utf8');
    return Object.fromEntries(
      text
        .split(/\r?\n/)
        .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
        .filter((m): m is RegExpMatchArray => m !== null)
        .map((m) => [m[1] as string, m[2] as string]),
    );
  } catch {
    return {};
  }
}

/** Connection string of the test database: the development one, with the database name swapped. */
export function testDatabaseUrl(): string {
  if (process.env.E2E_DATABASE_URL) return process.env.E2E_DATABASE_URL;
  const base = process.env.DATABASE_URL ?? rootEnv().DATABASE_URL ?? 'postgresql://ems:ems_dev_password@localhost:5435/ems';
  const url = new URL(base);
  url.pathname = '/ems_test';
  return url.toString();
}
