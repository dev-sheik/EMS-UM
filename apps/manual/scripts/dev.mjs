// `npm run dev`: prepares the local D1 database, then runs the Worker API (8787) and the UI (5180).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';

const run = (cmd, opts = {}) => spawn(cmd, { stdio: 'inherit', shell: true, ...opts });
const [maj, min] = process.versions.node.split('.').map(Number);
const wranglerOk = maj > 22 || (maj === 22 && min >= 19);

if (!existsSync('.dev.vars')) {
  writeFileSync('.dev.vars', 'ADMIN_TOKEN=dev-token\n');
  console.log('Created .dev.vars: editor token for local use is "dev-token".');
}

const children = [];
if (wranglerOk) {
  const m = spawnSync('npx wrangler d1 migrations apply ems-manual --local', { stdio: 'inherit', shell: true });
  if (m.status !== 0) process.exit(m.status ?? 1);
  children.push(run('npx wrangler dev --port 8787'));
} else {
  console.warn(`\nNode ${process.versions.node} is too old for wrangler (needs >= 22.19; this repo pins Node 24 in .nvmrc).`);
  console.warn('Starting the UI only: pages will show API errors until you switch Node versions.\n');
}
children.push(run('npx vite'));

const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', (code) => { stop(); process.exit(code ?? 0); }));
