// Loads content/<slug>.md into D1 (updates the article with that slug, keeps its section and order).
// Usage: node scripts/import-content.mjs [--remote]   (default: local database)
// Writes the SQL to a temp file, then runs it through wrangler. Re-runnable.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../content');
const remote = process.argv.includes('--remote');
const q = (s) => `'${s.replaceAll("'", "''")}'`;

const sql = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.md')).sort()) {
  const slug = f.slice(0, -3);
  const body = readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n').trim();
  // summary = first sentence of "What this screen is for"
  const m = /## What this screen is for\s+([\s\S]*?)(?:\n## |$)/.exec(body);
  const summary = (m ? m[1].replace(/\s+/g, ' ').trim() : '').slice(0, 300);
  sql.push(`UPDATE articles SET body=${q(body)}${summary ? `, summary=${q(summary)}` : ''}, updated_at=datetime('now') WHERE slug=${q(slug)};`);
}
const file = join(tmpdir(), 'ems-manual-content.sql');
writeFileSync(file, sql.join('\n') + '\n');
console.log(`${sql.length} articles -> ${remote ? 'REMOTE' : 'local'} D1`);
// Run wrangler with the same Node that runs this script (wrangler needs Node >= 22.19).
const bin = ['../node_modules/wrangler/bin/wrangler.js', '../../../node_modules/wrangler/bin/wrangler.js'].map((p) => join(here, p)).find(existsSync);
if (!bin) throw new Error('wrangler is not installed. Run npm install first.');
const r = spawnSync(process.execPath, [bin, 'd1', 'execute', 'ems-manual', remote ? '--remote' : '--local', '--file', file], { stdio: 'inherit' });
process.exit(r.status ?? 1);
