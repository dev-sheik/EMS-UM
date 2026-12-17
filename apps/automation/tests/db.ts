import pg from 'pg';
import { testDatabaseUrl } from '../env.js';

/** Removes every holiday, so a test can add its own without clashing with an earlier run. */
export async function resetHolidays(): Promise<void> {
  const url = new URL(testDatabaseUrl());
  if (url.pathname.slice(1) !== 'ems_test') throw new Error('The browser tests only reset a database called ems_test.');
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    await client.query('DELETE FROM holidays');
  } finally {
    await client.end();
  }
}

/**
 * Clears everything the Programmes & Branches tests create (programmes, and anything that hangs off them),
 * so the suite starts from the same empty state every time, including when it is re-run from the UI.
 * Refuses to touch any database that is not called ems_test.
 */
export async function resetProgrammes(): Promise<void> {
  const url = new URL(testDatabaseUrl());
  if (url.pathname.slice(1) !== 'ems_test') throw new Error('The browser tests only reset a database called ems_test.');
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    await client.query('TRUNCATE programmes RESTART IDENTITY CASCADE');
  } finally {
    await client.end();
  }
}

async function withTestDb<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const url = new URL(testDatabaseUrl());
  if (url.pathname.slice(1) !== 'ems_test') throw new Error('The browser tests only reset a database called ems_test.');
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

/** Removes every document (and its files), so the Documents tests start empty. */
export const resetDocuments = () => withTestDb((c) => c.query('DELETE FROM documents').then(() => undefined));

/** A document with one application-generated file, added straight to the database. */
export const seedDocument = (title: string) =>
  withTestDb(async (c) => {
    const doc = await c.query<{ id: number }>('INSERT INTO documents (title, "updatedAt") VALUES ($1, now()) RETURNING id', [title]);
    const user = await c.query<{ id: number }>('SELECT id FROM users ORDER BY id LIMIT 1');
    await c.query(
      'INSERT INTO document_files ("documentId", source, "fileName", "mimeType", size, data, "uploadedById") VALUES ($1, \'APP_GENERATED\', \'r.txt\', \'text/plain\', 1, $2, $3)',
      [doc.rows[0]!.id, Buffer.from('x'), user.rows[0]!.id],
    );
  });
