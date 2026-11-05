import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import pg from 'pg';
import { ADMIN_PASSWORD, JWT_SECRET, testDatabaseUrl } from './env.js';

/**
 * Gets the test database ready before the test server starts: creates it if needed, applies the
 * migrations, seeds roles / menus / the admin user, and clears everything the tests create.
 * It refuses to touch any database whose name is not "ems_test".
 */
const url = new URL(testDatabaseUrl());
const name = url.pathname.slice(1);
if (name !== 'ems_test') {
  console.error(`Refusing to prepare "${name}": the browser tests only use a database called ems_test.`);
  process.exit(1);
}

const serverDir = resolve(import.meta.dirname, '../server');
const env = { ...process.env, DATABASE_URL: url.toString(), JWT_ACCESS_SECRET: JWT_SECRET, SEED_ADMIN_PASSWORD: ADMIN_PASSWORD };

function run(args: string[]) {
  const result = spawnSync('npx', args, { cwd: serverDir, env, stdio: 'inherit', shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// 1. Create the database if it is missing (connect to the server's default database to do so).
const admin = new URL(url.toString());
admin.pathname = '/postgres';
const maintenance = new pg.Client({ connectionString: admin.toString() });
await maintenance.connect();
const exists = await maintenance.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
if (exists.rowCount === 0) {
  await maintenance.query(`CREATE DATABASE "${name}"`);
  console.log(`Created database ${name}.`);
}
await maintenance.end();

// 2. Tables and starting data.
run(['prisma', 'migrate', 'deploy']);
run(['prisma', 'db', 'seed']);

// 3. Start every run from the same state: no programmes (and so nothing that hangs off them), only the admin user.
const client = new pg.Client({ connectionString: url.toString() });
await client.connect();
await client.query('TRUNCATE programmes RESTART IDENTITY CASCADE');
await client.query(`DELETE FROM sessions WHERE "userId" IN (SELECT id FROM users WHERE "loginId" <> 'admin')`);
await client.query(`DELETE FROM user_access WHERE "userId" IN (SELECT id FROM users WHERE "loginId" <> 'admin')`);
await client.query(`DELETE FROM user_roles WHERE "userId" IN (SELECT id FROM users WHERE "loginId" <> 'admin')`);
await client.query(`DELETE FROM login_restrictions WHERE "userId" IN (SELECT id FROM users WHERE "loginId" <> 'admin')`);
await client.query(`DELETE FROM audit_logs WHERE "userId" IN (SELECT id FROM users WHERE "loginId" <> 'admin')`);
await client.query(`DELETE FROM users WHERE "loginId" <> 'admin'`);
await client.end();
console.log('Test database is ready.');
