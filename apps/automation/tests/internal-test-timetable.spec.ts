import { emptyInternalTest } from '@ems/shared';
import { READER_LOGIN, READER_PASSWORD } from '../env.js';
import { resetHolidays, resetProgrammes } from './db.js';
import { expect, signIn, test } from './fixtures.js';
import { adminApi, saveNominalRoll, seedNominalRollData } from './seed.js';

/**
 * Internal Test Timetable (Exam Preparation menu). The seeded batch is in semester 1 and has two papers, RS1 and RS2.
 * The tests run in order: dates are filled from a Saturday (Sunday is skipped), changed, saved, exported and cleared.
 */
test.describe.configure({ mode: 'serial' });

const SCREEN = '/exam-preparation/internal-test-timetable';
const YEAR = new Date().getFullYear();
const SATURDAY = '2030-01-05';

test.beforeAll(async () => {
  await resetProgrammes();
  await resetHolidays();
  await saveNominalRoll(await seedNominalRollData(YEAR));
  const api = await adminApi();
  try {
    const screen = await api.get<{ levels: { id: number }[] }>('/internal-tests/screen');
    await api.post('/internal-tests', { ...emptyInternalTest(), levelId: screen.levels[0]!.id, code: 'CIA1', name: 'CIA Test One' });
  } finally {
    await api.close();
  }
});

type Page = import('@playwright/test').Page;
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const status = (page: Page) => page.getByRole('status');
const date = (page: Page, subject: string) => page.getByLabel(new RegExp(`^Date of ${subject} for`));
const session = (page: Page, subject: string) => page.getByLabel(new RegExp(`^Session of ${subject} for`));

test('shows the semester 1 papers of the batch, one column per paper', async ({ page }) => {
  await page.goto(SCREEN);
  await expect(page.getByRole('columnheader', { name: 'Paper #1' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Paper #2' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Paper #3' })).toHaveCount(0);
  await expect(page.getByText('RS1', { exact: true })).toBeVisible();
  await expect(page.getByText('RS2', { exact: true })).toBeVisible();
  await expect(save(page)).toBeDisabled();
});

test('Fill dates gives consecutive working days and skips Sunday', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Start date').fill(SATURDAY);
  await page.getByRole('button', { name: 'Fill dates' }).click();
  await expect(date(page, 'RS1')).toHaveValue('2030-01-05');
  await expect(date(page, 'RS2')).toHaveValue('2030-01-07'); // Sunday 6th skipped
  await expect(session(page, 'RS1')).toHaveValue('FORENOON');
  await expect(status(page)).toHaveText('EDITING');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');
});

test('the saved dates are still there after a reload; a session can be changed', async ({ page }) => {
  await page.goto(SCREEN);
  await expect(date(page, 'RS2')).toHaveValue('2030-01-07');
  await session(page, 'RS2').selectOption('AFTERNOON');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');
});

test('a paper with a date but no session is refused', async ({ page }) => {
  await page.goto(SCREEN);
  await session(page, 'RS1').selectOption('');
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText('Choose the session');
});

test('a date on a Sunday is flagged', async ({ page }) => {
  await page.goto(SCREEN);
  await date(page, 'RS1').fill('2030-01-06');
  await expect(page.getByText('Holiday: Sunday').first()).toBeVisible();
});

test('Export downloads an Excel file', async ({ page }) => {
  await page.goto(SCREEN);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  expect((await download).suggestedFilename()).toBe('internal-test-timetable.xlsx');
});

test('Clear Ex.Date removes every date', async ({ page }) => {
  await page.goto(SCREEN);
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Clear Ex.Date' }).click();
  await expect(date(page, 'RS1')).toHaveValue('');
  await expect(date(page, 'RS2')).toHaveValue('');
});

test('a read-only user can see the grid but not change it', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, READER_LOGIN, READER_PASSWORD);
  await page.goto(SCREEN);
  await expect(page.getByRole('columnheader', { name: 'Paper #1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Start date')).toHaveCount(0);
  await context.close();
});
