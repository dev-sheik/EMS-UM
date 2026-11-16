import { READER_LOGIN, READER_PASSWORD } from '../env.js';
import { resetProgrammes } from './db.js';
import { expect, signIn, test } from './fixtures.js';
import { seedNominalRollData } from './seed.js';

/**
 * Student Subject Changes (Exam Preparation menu). The tests run in order and build on each other: the first
 * student's subjects are saved, an arrear is added, a subject is swapped and the swap is cancelled.
 */
test.describe.configure({ mode: 'serial' });

const SCREEN = '/exam-preparation/student-subject-changes';
const ROLL = '/exam-preparation/nominal-roll';
const YEAR = new Date().getFullYear();

test.beforeAll(async () => {
  await resetProgrammes();
  await seedNominalRollData(YEAR);
});

type Page = import('@playwright/test').Page;
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const status = (page: Page) => page.getByRole('status');
const register = (page: Page, code: string) => page.getByLabel(`Register for ${code}`);

test('opens on the first student with the three sections', async ({ page }) => {
  await page.goto(SCREEN);
  await expect(page.getByText('A. Registered subjects')).toBeVisible();
  await expect(page.getByText('B. Subject changes')).toBeVisible();
  await expect(page.getByText('C. Add arrear or improvement subject')).toBeVisible();
  await expect(page.getByText('Roll Student A', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('not on a saved roll yet')).toBeVisible();
  await expect(register(page, 'RS1')).not.toBeChecked();
  await expect(register(page, 'RS2')).not.toBeChecked();
  await expect(save(page)).toBeDisabled();
});

test('ticked subjects are saved, and the roll screen shows them', async ({ page }) => {
  await page.goto(SCREEN);
  await register(page, 'RS1').check();
  await register(page, 'RS2').check();
  await expect(status(page)).toHaveText('EDITING');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');
  await expect(page.getByText('not on a saved roll yet')).toHaveCount(0);

  await page.reload();
  await expect(register(page, 'RS1')).toBeChecked();
  await expect(register(page, 'RS2')).toBeChecked();

  // The Nominal Roll screen reads the same stored roll.
  await page.goto(ROLL);
  await expect(page.getByLabel('Roll Student A: RS1')).toBeChecked();
  await expect(page.getByLabel('Roll Student A: RS2')).toBeChecked();
  await expect(page.getByText('1 students · 2 registrations')).toBeVisible();
});

test('adds an arrear subject found by searching', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Find a subject of this branch (this or an earlier semester)').fill('RS3');
  await page.getByRole('button', { name: 'Add as arrear' }).click();
  await expect(page.getByRole('button', { name: 'Remove RS3' })).toBeVisible();
  await expect(status(page)).toHaveText('EDITING');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');

  await page.reload();
  await expect(page.getByRole('button', { name: 'Remove RS3' })).toBeVisible();
});

test('records a subject change, and the roll follows it', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Subject the student was due to take').selectOption({ label: 'RS1 · Roll Common Subject' });
  await page.getByLabel('Subject taken instead').fill('RS4');
  await page.getByRole('button', { name: /RS4/ }).click();
  await page.getByLabel('Remarks (optional)').fill('elective');
  await page.getByRole('button', { name: 'Record change' }).click();

  await expect(page.getByRole('row', { name: /RS1 · Roll Common Subject.*RS4 · Roll Elective Subject.*Active/ })).toBeVisible();
  await expect(register(page, 'RS1')).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Remove RS4' })).toBeVisible();

  await page.goto(ROLL);
  await expect(page.getByLabel('Roll Student A: RS1')).not.toBeChecked();
});

test('a change cannot be recorded or cancelled while edits are unsaved', async ({ page }) => {
  await page.goto(SCREEN);
  await register(page, 'RS2').uncheck();
  await expect(status(page)).toHaveText('EDITING');
  await expect(page.getByRole('button', { name: 'Record change' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Cancel change' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(register(page, 'RS2')).toBeChecked();
});

test('cancelling a change puts the original subject back', async ({ page }) => {
  await page.goto(SCREEN);
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Cancel change' }).click();

  await expect(page.getByRole('row', { name: /RS1 · Roll Common Subject.*RS4 · Roll Elective Subject.*Cancelled/ })).toBeVisible();
  await expect(register(page, 'RS1')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Remove RS4' })).toHaveCount(0);
});

test('a read-only user can look but not change anything', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, READER_LOGIN, READER_PASSWORD);

  await page.goto(SCREEN);
  await expect(page.getByText('A. Registered subjects')).toBeVisible();
  await expect(register(page, 'RS1')).toBeDisabled();
  await expect(page.getByText('You have read-only access, so subjects cannot be added.')).toBeVisible();
  for (const name of ['Save', 'Cancel', 'Record change', 'Cancel change']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await context.close();
});
