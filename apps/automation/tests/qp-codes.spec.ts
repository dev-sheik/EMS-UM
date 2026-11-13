import { READER_LOGIN, READER_PASSWORD } from '../env.js';
import { resetProgrammes } from './db.js';
import { expect, signIn, test } from './fixtures.js';
import { saveNominalRoll, seedNominalRollData } from './seed.js';

/**
 * Question Paper Code Assignment (Exam Preparation menu). The tests run in order and build on each other:
 * codes are filled in, saved, shared between two subjects, and cleared.
 */
test.describe.configure({ mode: 'serial' });

const SCREEN = '/exam-preparation/qp-code-assignment';
const YEAR = new Date().getFullYear();

test.beforeAll(async () => {
  await resetProgrammes();
  await saveNominalRoll(await seedNominalRollData(YEAR));
});

type Page = import('@playwright/test').Page;
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const status = (page: Page) => page.getByRole('status');
const code = (page: Page, subject: string) => page.getByLabel(`Q.P. code of ${subject}`);

test('lists the subjects students registered for, with how many', async ({ page }) => {
  await page.goto(SCREEN);
  // RS1 and RS2 (two students each) and RS3 (one arrear); RS4 is not registered by anyone.
  await expect(page.getByText('3 subjects · 3 without a question paper code')).toBeVisible();
  await expect(page.getByRole('row', { name: /RS1.*Roll Common Subject.*2/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /RS3.*Roll Arrear Subject.*1/ })).toBeVisible();
  await expect(page.getByLabel('Q.P. code of RS4')).toHaveCount(0);
  await expect(save(page)).toBeDisabled();
});

test('the Subjects and Students filters narrow the list', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Subjects', { exact: true }).selectOption('ARREAR');
  await expect(page.getByText('1 subjects · 1 without a question paper code')).toBeVisible();
  await page.getByLabel('Subjects', { exact: true }).selectOption('BOTH');
  // Every subject offered this year has registered students, so there are no unregistered ones to list.
  await page.getByLabel('Students', { exact: true }).selectOption('UNREGISTERED');
  await expect(page.getByText('No subjects match these filters.')).toBeVisible();
});

test('"Use subject code" fills the blank rows and Save keeps them', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'Use subject code' }).click();
  await expect(code(page, 'RS1')).toHaveValue('RS1');
  await expect(code(page, 'RS2')).toHaveValue('RS2');
  await expect(status(page)).toHaveText('EDITING');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');

  await page.reload();
  await expect(code(page, 'RS1')).toHaveValue('RS1');
  await expect(page.getByText('3 subjects · 0 without a question paper code')).toBeVisible();
});

test('two subjects can share one question paper code', async ({ page }) => {
  await page.goto(SCREEN);
  await code(page, 'RS2').fill('RS1');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');
  await page.reload();
  await expect(code(page, 'RS2')).toHaveValue('RS1');
});

test('Clear codes empties them, and Cancel brings them back', async ({ page }) => {
  await page.goto(SCREEN);
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Clear codes' }).click();
  await expect(code(page, 'RS1')).toHaveValue('');
  await expect(status(page)).toHaveText('EDITING');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(code(page, 'RS1')).toHaveValue('RS1');
});

test('a read-only user can see the codes but not change them', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, READER_LOGIN, READER_PASSWORD);

  await page.goto(SCREEN);
  await expect(code(page, 'RS1')).toBeDisabled();
  for (const name of ['Save', 'Cancel', 'Use subject code', 'Clear codes']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await context.close();
});
