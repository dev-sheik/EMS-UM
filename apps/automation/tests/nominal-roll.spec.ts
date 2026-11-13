import { READER_LOGIN, READER_PASSWORD } from '../env.js';
import { resetProgrammes } from './db.js';
import { expect, signIn, test } from './fixtures.js';
import { seedNominalRollData } from './seed.js';

/**
 * Nominal Roll (Exam Preparation menu). The tests run in order and build on each other: the roll is
 * generated with Auto, changed by hand, saved, reloaded, and generated again.
 */
test.describe.configure({ mode: 'serial' });

const SCREEN = '/exam-preparation/nominal-roll';
const YEAR = new Date().getFullYear();

test.beforeAll(async () => {
  await resetProgrammes(); // also clears the subjects, students and rolls that hang off programmes
  await seedNominalRollData(YEAR);
});

const save = (page: import('@playwright/test').Page) => page.getByRole('button', { name: 'Save', exact: true });
const status = (page: import('@playwright/test').Page) => page.getByRole('status');
const tick = (page: import('@playwright/test').Page, student: string, code: string) => page.getByLabel(`${student}: ${code}`);

test('asks for Auto when no roll has been saved yet', async ({ page }) => {
  await page.goto(SCREEN);
  await expect(page.getByText('No nominal roll has been saved for this cycle, batch and branch yet. Click Auto to build it.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Auto' })).toBeEnabled();
  await expect(save(page)).toBeDisabled();
  await expect(status(page)).toHaveCount(0);
});

test('Auto builds a draft: common subjects ticked, optional ones left for staff', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'Auto' }).click();

  await expect(status(page)).toHaveText('EDITING');
  await expect(page.getByText('2 students · 2 registrations · not saved yet')).toBeVisible();
  for (const student of ['Roll Student A', 'Roll Student B']) {
    await expect(tick(page, student, 'RS1')).toBeChecked();
    await expect(tick(page, student, 'RS2')).not.toBeChecked();
  }
  await expect(save(page)).toBeEnabled();
});

test('a draft is not stored until Save', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'Auto' }).click();
  await expect(status(page)).toHaveText('EDITING');
  await page.reload();
  await expect(page.getByText('No nominal roll has been saved for this cycle, batch and branch yet. Click Auto to build it.')).toBeVisible();
});

test('changes made by hand are saved and come back after a reload', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'Auto' }).click();
  await tick(page, 'Roll Student A', 'RS2').check();
  await tick(page, 'Roll Student B', 'RS1').uncheck();
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');

  await page.reload();
  await expect(page.getByText('2 students · 2 registrations')).toBeVisible();
  await expect(tick(page, 'Roll Student A', 'RS1')).toBeChecked();
  await expect(tick(page, 'Roll Student A', 'RS2')).toBeChecked();
  await expect(tick(page, 'Roll Student B', 'RS1')).not.toBeChecked();
});

test('running Auto again keeps what was added by hand and restores the automatic ticks', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'Auto' }).click();
  await expect(tick(page, 'Roll Student A', 'RS2')).toBeChecked(); // added by hand earlier, kept
  await expect(tick(page, 'Roll Student B', 'RS1')).toBeChecked(); // automatic, so it is back
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(tick(page, 'Roll Student B', 'RS1')).not.toBeChecked(); // Cancel returns to the saved roll
});

test('Cancel puts back the saved roll after a change', async ({ page }) => {
  await page.goto(SCREEN);
  await tick(page, 'Roll Student B', 'RS2').check();
  await expect(status(page)).toHaveText('EDITING');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(tick(page, 'Roll Student B', 'RS2')).not.toBeChecked();
  await expect(status(page)).toHaveCount(0);
});

test('a read-only user can see the roll but not change it', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, READER_LOGIN, READER_PASSWORD);

  await page.goto(SCREEN);
  await expect(page.getByText('2 students · 2 registrations')).toBeVisible();
  await expect(tick(page, 'Roll Student A', 'RS2')).toBeDisabled();
  for (const name of ['Auto', 'Save', 'Cancel']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await context.close();
});
