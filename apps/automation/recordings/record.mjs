// Records the manual's walk-through videos from the real EMS screens.
//   node recordings/record.mjs [programmes-branches|subjects|students]...   (default: all, in order)
// Needs the test stack running (see README "Browser tests"): server 4100, client 5174, database ems_test.
// Videos are written to recordings/out/<module>.webm
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { chromium, signIn, startRecording } from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'out');
const TMP = join(here, '.tmp');
mkdirSync(OUT, { recursive: true });

const save = (page) => page.getByRole('button', { name: 'Save', exact: true });
// Labels of mandatory fields end with a star, so match "Label" or "Label *".
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const field = (page, label) => page.getByLabel(new RegExp(`^${escapeRe(label)}\\s*\\*?$`));
const goTo = async (rec, menu, module) => {
  await rec.click(rec.page.getByRole('button', { name: menu, exact: true }), `Open the ${menu} menu`);
  await rec.click(rec.page.getByText(module, { exact: true }).first(), `Choose ${module}`);
};

const scenarios = {
  async 'programmes-branches'(rec) {
    const { page } = rec;
    await rec.say('Programmes & Branches: build the course structure', 2200);
    await goTo(rec, 'Setup', 'Programmes & Branches');
    await rec.say('Left side: the list. Right side: the details (Dashboard)', 2600);

    // Batch
    await rec.click(page.getByRole('button', { name: 'New Batch' }), 'Step 1: Click New Batch to add a new batch year');
    await rec.type(page.getByLabel('New batch (year)'), '2030', 'Type the batch year, for example 2030');
    await rec.click(page.getByRole('button', { name: 'Add', exact: true }), 'Click Add');
    await rec.say('The new batch is added to the list', 1800);
    await rec.click(page.getByRole('button', { name: /Back to Programmes/ }), 'Click Back to Programmes & Branches');

    // Level
    await rec.pick(page.getByLabel('Batch', { exact: true }).first(), '2026', 'Choose the batch to work in');
    await rec.click(page.getByRole('button', { name: 'New level' }), 'Step 2: Click New level (for example Under Graduate)');
    await rec.type(field(page, 'Code'), 'UG', 'Type the Code');
    await rec.type(field(page, 'Full name'), 'Under Graduate', 'Type the Full name');
    await rec.type(field(page, 'Short name'), 'UG');
    await rec.type(page.getByLabel('Number of years'), '4', 'Number of years and Semesters');
    await rec.type(field(page, 'Semesters'), '8');
    await rec.type(page.getByLabel('Application fee'), '100', 'Default exam fees: these are copied to categories and branches');
    await rec.type(page.getByLabel('Theory fee'), '400');
    await rec.click(save(page), 'Click Save');
    await rec.say('Status shows SAVED. The level is now in the list', 2200);

    // Category
    await rec.click(page.getByRole('button', { name: '+ category' }), 'Step 3: Click + category (for example Engineering)');
    await rec.type(field(page, 'Code'), 'ENG', 'Type Code and Full name');
    await rec.type(field(page, 'Full name'), 'Engineering');
    await rec.click(save(page), 'Click Save');
    await rec.say('The category is saved under the level', 2000);

    // Branch
    await rec.click(page.getByRole('button', { name: '+ branch' }), 'Step 4: Click + branch (for example Computer Science)');
    await rec.type(field(page, 'Code'), '104', 'Type Code and Full name');
    await rec.type(field(page, 'Full name'), 'B.E Computer Science Engineering');
    await rec.click(save(page), 'Click Save');
    await rec.say('Done. Subjects and students are always added under a branch', 2800);
  },

  async subjects(rec) {
    const { page } = rec;
    await rec.say('Subjects: add the subjects of a branch', 2200);
    await goTo(rec, 'Setup', 'Subjects');
    await rec.pick(page.getByLabel('Academic year'), '2026', 'Step 1: Choose the Academic year');
    await rec.point(page.getByLabel('Programme / branch'), 'Check the Programme / branch (the branch you created)');
    await rec.click(page.getByRole('button', { name: 'New subject' }), 'Step 2: Click New subject');
    await rec.type(field(page, 'Semester no.'), '1', 'Basic subject information');
    await rec.type(field(page, 'Subject code'), 'CS101');
    await rec.type(field(page, 'Subject name'), 'Programming in C');
    await rec.point(page.getByLabel('Common', { exact: true }), 'Subject type: tick Common or Optional');
    await rec.point(page.getByLabel('Theory', { exact: true }).first(), 'Step 3: Choose the Category (here: Theory)');
    await rec.say('Credit and fee configuration', 1200);
    await rec.type(field(page, 'Credits (C)'), '4');
    await rec.type(field(page, 'Exam fee'), '150', 'Exam fee and Arrear fee are mandatory. Enter 0 if no fee');
    await rec.type(field(page, 'Arrear fee'), '150');
    await rec.click(save(page), 'Step 4: Click Save');
    await rec.say('The subject is saved and shown in the list', 2400);
  },

  async students(rec) {
    const { page } = rec;
    await rec.say('Students: add a student to a batch and branch', 2200);
    await goTo(rec, 'Setup', 'Students');
    await rec.pick(page.getByLabel('Academic year'), '2026', 'Step 1: Choose the Academic year');
    await rec.point(page.getByLabel('Programme / branch'), 'Check the Programme / branch (the branch you created)');
    await rec.click(page.getByRole('button', { name: 'New student' }), 'Step 2: Click New student');
    await rec.type(field(page, 'Admission no.'), 'ADM2026001', 'Admission no. and Full name are mandatory');
    await rec.type(field(page, 'Full name'), 'Arun Kumar');
    await rec.click(page.getByLabel('Male', { exact: true }), 'Choose the Gender');
    await rec.click(save(page), 'Step 3: Click Save');
    await rec.say('The student is saved and shown in the list', 2400);
  },
};

const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(scenarios);
// A full run starts from the same data every time: no programmes (so no subjects or students) and no batch 2030.
if (names[0] === 'programmes-branches') {
  const url = new URL(process.env.DATABASE_URL ?? 'postgresql://ems:ems_dev_password@localhost:5435/ems_test');
  url.pathname = '/ems_test'; // never touch any other database
  const db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  await db.query('TRUNCATE programmes RESTART IDENTITY CASCADE');
  await db.query("DELETE FROM batches WHERE year = 2030").catch(() => {});
  await db.end();
}
const browser = await chromium.launch();
for (const name of names) {
  const run = scenarios[name];
  if (!run) throw new Error(`Unknown scenario "${name}"`);
  rmSync(TMP, { recursive: true, force: true });
  const rec = await startRecording(browser, TMP, name);
  try {
    await signIn(rec);
    await run(rec);
    const video = await rec.finish();
    renameSync(await video.path(), join(OUT, `${name}.webm`));
    console.log(`recorded ${name}`);
  } catch (e) {
    await rec.page.screenshot({ path: join(here, `.fail-${name}.png`) }).catch(() => {});
    console.error(`FAILED ${name}:`, String(e.message).split('\n')[0]);
    await rec.page.context().close().catch(() => {});
    process.exitCode = 1;
    break;
  }
}
await browser.close();
rmSync(TMP, { recursive: true, force: true });
