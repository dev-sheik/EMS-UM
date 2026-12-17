// Registers the PDFs in public/library in D1, so the Documents tab shows them.
//   public/library/generated/<slug>.pdf   printout made by EMS
//   public/library/client/<slug>.pdf      the client's original (add these later; same slug)
// Titles, modules and notes come from content/documents.json. A slug with no PDF yet simply shows "not added yet".
// Usage: node scripts/documents-sync.mjs [--remote]    Re-runnable: it never touches anything else.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const remote = process.argv.includes('--remote');
const q = (s) => `'${String(s).replaceAll("'", "''")}'`;
const manifest = JSON.parse(readFileSync(join(root, 'content/documents.json'), 'utf8'));

const sql = [];
manifest.forEach((d, i) => {
  const url = (kind) => (existsSync(join(root, 'public/library', kind, `${d.slug}.pdf`)) ? q(`/library/${kind}/${d.slug}.pdf`) : 'NULL');
  sql.push(
    `INSERT INTO reference_documents (slug, title, module, description, generated_url, client_url, sort_order) VALUES (${q(d.slug)}, ${q(d.title)}, ${q(d.module)}, ${q(d.description)}, ${url('generated')}, ${url('client')}, ${i + 1})` +
      ` ON CONFLICT(slug) DO UPDATE SET title=excluded.title, module=excluded.module, description=excluded.description, generated_url=excluded.generated_url, client_url=excluded.client_url, sort_order=excluded.sort_order, updated_at=datetime('now');`,
  );
});
// A slug taken out of the manifest is taken off the page too.
sql.push(`DELETE FROM reference_documents WHERE slug NOT IN (${manifest.map((d) => q(d.slug)).join(',')});`);

const file = join(tmpdir(), 'ems-manual-documents.sql');
writeFileSync(file, sql.join('\n') + '\n');
const withClient = manifest.filter((d) => existsSync(join(root, 'public/library/client', `${d.slug}.pdf`))).length;
const withGenerated = manifest.filter((d) => existsSync(join(root, 'public/library/generated', `${d.slug}.pdf`))).length;
console.log(`${manifest.length} documents (${withGenerated} EMS printouts, ${withClient} client originals) -> ${remote ? 'REMOTE' : 'local'} D1`);
const bin = ['../node_modules/wrangler/bin/wrangler.js', '../../../node_modules/wrangler/bin/wrangler.js'].map((p) => join(here, p)).find(existsSync);
if (!bin) throw new Error('wrangler is not installed. Run npm install first.');
const r = spawnSync(process.execPath, [bin, 'd1', 'execute', 'ems-manual', remote ? '--remote' : '--local', '--file', file], { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
