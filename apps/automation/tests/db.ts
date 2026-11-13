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
