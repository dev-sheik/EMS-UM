import { READER_LOGIN, READER_PASSWORD } from '../env.js';
import { resetHolidays, resetProgrammes } from './db.js';
import { expect, signIn, test } from './fixtures.js';
import { adminApi, saveNominalRoll, seedNominalRollData } from './seed.js';

/**
 * Exam Timetable (Exam Preparation menu). The tests run in order and build on each other: dates and sessions are set,
 * checked against holidays and clashes, moved in bulk, summarised and exported.
 */
test.describe.configure({ mode: 'serial' });

const SCREEN = '/exam-preparation/exam-timetable';
const YEAR = new Date().getFullYear();
const DAY1 = `${YEAR}-12-01`;
const DAY2 = `${YEAR}-12-02`;
const DAY3 = `${YEAR}-12-03`;

test.beforeAll(async () => {
  await resetProgrammes();
  await resetHolidays();
  await saveNominalRoll(await seedNominalRollData(YEAR));
});

type Page = import('@playwright/test').Page;
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const status = (page: Page) => page.getByRole('status');
const date = (page: Page, subject: string) => page.getByLabel(`Exam date of ${subject}`);
const session = (page: Page, subject: string) => page.getByLabel(`Session of ${subject}`);
const code = (page: Page, subject: string) => page.getByLabel(`Q.P. code of ${subject}`);

test('current subjects and arrear subjects are in separate panels', async ({ page }) => {
  await page.goto(SCREEN);
  await expect(page.getByText('Current subjects')).toBeVisible();
  await expect(page.getByText('Arrear subjects')).toBeVisible();
  // RS1 and RS2 are regular subjects (two students each); RS3 is the one arrear.
  await expect(page.getByRole('row', { name: /RS1.*Roll Common Subject.*2/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /RS3.*Roll Arrear Subject.*1/ })).toBeVisible();
  await expect(page.getByText('2 subjects')).toBeVisible();
  await expect(page.getByText('1 subjects')).toBeVisible();
  await expect(save(page)).toBeDisabled();
});

test('a date and session are saved and come back after a reload', async ({ page }) => {
  await page.goto(SCREEN);
  await code(page, 'RS1').fill('P1');
  await date(page, 'RS1').fill(DAY1);
  await session(page, 'RS1').selectOption('FORENOON');
  await expect(status(page)).toHaveText('EDITING');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');

  await page.reload();
  await expect(date(page, 'RS1')).toHaveValue(DAY1);
  await expect(session(page, 'RS1')).toHaveValue('FORENOON');
  await expect(code(page, 'RS1')).toHaveValue('P1');
});

test('subjects that share a question paper code share its date and session', async ({ page }) => {
  await page.goto(SCREEN);
  await code(page, 'RS2').fill('P1'); // joins the paper that already has a date and session
  await expect(date(page, 'RS2')).toHaveValue(DAY1);
  await expect(session(page, 'RS2')).toHaveValue('FORENOON');

  await date(page, 'RS1').fill(DAY2); // moving one moves the other
  await expect(date(page, 'RS2')).toHaveValue(DAY2);
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');
});

test('two different papers in the same session are reported as a clash', async ({ page }) => {
  await page.goto(SCREEN);
  await code(page, 'RS2').fill('P2');
  await date(page, 'RS2').fill(DAY2);
  await session(page, 'RS2').selectOption('FORENOON');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');
  await expect(page.getByText('2 students have two different papers in the same session')).toBeVisible();

  await session(page, 'RS2').selectOption('AFTERNOON');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');
  await expect(page.getByText(/have two different papers in the same session/)).toHaveCount(0);
});

test('a date on a holiday is flagged and needs a second confirmation to save', async ({ page }) => {
  const api = await adminApi();
  await api.post('/holidays', { date: DAY3, nature: 'Test Holiday', isFullDay: true, periods: [] });
  await api.close();

  await page.goto(SCREEN);
  await date(page, 'RS1').fill(DAY3);
  await expect(page.getByText('Holiday: Test Holiday').first()).toBeVisible();

  let asked = '';
  page.once('dialog', (dialog) => {
    asked = dialog.message();
    void dialog.dismiss();
  });
  await save(page).click();
  await expect(status(page)).toHaveText('EDITING'); // dismissed, so nothing was saved
  expect(asked).toContain('fall on a holiday');

  page.once('dialog', (dialog) => void dialog.accept());
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');
});

test('dates can be set and moved for the selected subjects at once', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Select RS1').check();
  await page.getByLabel('Exam date', { exact: true }).fill(DAY1);
  await page.getByRole('button', { name: 'Set date' }).click();
  await expect(date(page, 'RS1')).toHaveValue(DAY1);

  await page.getByLabel('Move dates by (days)').fill('2');
  await page.getByRole('button', { name: 'Move' }).click();
  await expect(date(page, 'RS1')).toHaveValue(DAY3);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
});

test('the abstract summarises papers and students for each session', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'Abstract' }).click();
  await expect(page.getByRole('row', { name: /FN\s+1\s+2/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /AN\s+1\s+2/ })).toBeVisible();
});

test('Export downloads the timetable as an Excel file', async ({ page }) => {
  await page.goto(SCREEN);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export' }).click()]);
  expect(download.suggestedFilename()).toBe('exam-timetable.xlsx');
});

test('Clear dates empties the dates and sessions of the selected subjects', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Select RS2').check();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Clear dates' }).click();
  await expect(date(page, 'RS2')).toHaveValue('');
  await expect(session(page, 'RS2')).toHaveValue('');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(date(page, 'RS2')).not.toHaveValue('');
});

test('a read-only user can see the timetable but not change it', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, READER_LOGIN, READER_PASSWORD);

  await page.goto(SCREEN);
  await expect(date(page, 'RS1')).toBeDisabled();
  for (const name of ['Save', 'Cancel', 'Set date', 'Clear dates']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await context.close();
});
