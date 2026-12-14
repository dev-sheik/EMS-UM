import { READER_LOGIN, READER_PASSWORD } from '../env.js';
import { resetProgrammes } from './db.js';
import { expect, signIn, test } from './fixtures.js';
import { saveNominalRoll, seedNominalRollData } from './seed.js';

/**
 * Exam Application Forms (Exam Preparation menu). The seeded roll has two students: A has RS1 and RS2 as regular papers
 * and RS3 as an arrear, B has RS1 and RS2. Fees: application 100 (programme); each subject's exam fee 150 and arrear fee 200.
 */
test.describe.configure({ mode: 'serial' });

const SCREEN = '/exam-preparation/exam-application-forms';
const YEAR = new Date().getFullYear();

test.beforeAll(async () => {
  await resetProgrammes();
  await saveNominalRoll(await seedNominalRollData(YEAR));
});

type Page = import('@playwright/test').Page;
// Rows of the student list on the left (the form on the right has table rows too).
const row = (page: Page, name: string) => page.getByRole('complementary', { name: 'Students' }).getByRole('row', { name: new RegExp(name) });
const sheet = (page: Page) => page.locator('.application-sheet').first();

test('lists the students with their papers and fee', async ({ page }) => {
  await page.goto(SCREEN);
  // A: 3 papers, 100 + 150 + 150 + 200 (arrear fee) = 600. B: 2 papers, 100 + 150 + 150 = 400.
  await expect(row(page, 'Roll Student A')).toContainText('3');
  await expect(row(page, 'Roll Student A')).toContainText('600.00');
  await expect(row(page, 'Roll Student B')).toContainText('400.00');
});

test('shows the application form as it will print', async ({ page }) => {
  await page.goto(SCREEN);
  const form = sheet(page);
  await expect(form.getByRole('heading', { name: /Application for examination/ })).toBeVisible();
  await expect(form.getByText('Roll Student A', { exact: true })).toBeVisible();
  await expect(form.getByText('Regular & Arrear')).toBeVisible();
  await expect(form.getByText('1 Test Street')).toBeVisible();
  for (const code of ['RS1', 'RS2', 'RS3']) await expect(form.getByText(code, { exact: true })).toBeVisible();
  await expect(form.getByText('Re-appearance')).toBeVisible(); // the arrear paper
  await expect(form.getByText('First appearance').first()).toBeVisible();
  await expect(form.getByRole('row', { name: /Total payable.*600\.00/ })).toBeVisible();
  await expect(form.getByRole('img', { name: /^Barcode of / })).toBeVisible();
});

test('choosing another student shows that student\'s form', async ({ page }) => {
  await page.goto(SCREEN);
  await row(page, 'Roll Student B').click();
  await expect(sheet(page).getByText('Roll Student B', { exact: true })).toBeVisible();
  await expect(sheet(page).getByText('Regular', { exact: true })).toBeVisible();
  await expect(sheet(page).getByRole('row', { name: /Total payable.*400\.00/ })).toBeVisible();
});

test('the Arrear filter keeps only students with arrears, and their arrear papers', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Application', { exact: true }).selectOption('ARREAR');
  await expect(row(page, 'Roll Student A')).toContainText('300.00'); // 100 application + 200 arrear fee
  await expect(row(page, 'Roll Student B')).toHaveCount(0);
  await expect(sheet(page).getByText('RS3', { exact: true })).toBeVisible();
  await expect(sheet(page).getByText('RS1', { exact: true })).toHaveCount(0);
});

test('the Regular filter lists the regular papers only', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Application', { exact: true }).selectOption('REGULAR');
  await expect(row(page, 'Roll Student A')).toContainText('400.00');
  await expect(row(page, 'Roll Student B')).toBeVisible();
  await expect(sheet(page).getByText('RS3', { exact: true })).toHaveCount(0);
});

test('Print all puts each form on its own A4 page', async ({ page }) => {
  await page.goto(SCREEN);
  // Keep the print sheets on screen: a real print dialog would close them again the moment it finishes.
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await page.getByRole('button', { name: 'Print all (2 forms)' }).click();
  await expect(page.locator('.page-application .application-sheet')).toHaveCount(2);

  // What the printer would receive: two forms, one A4 page each, and none of the menus or lists.
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
  expect(pages).toBe(2);
});

test('a read-only user gets the forms without address and contact details', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, READER_LOGIN, READER_PASSWORD);

  await page.goto(SCREEN);
  await expect(sheet(page).getByText('Roll Student A', { exact: true })).toBeVisible();
  await expect(page.getByText('Addresses and contact details are left off these forms')).toBeVisible();
  await expect(page.getByText('1 Test Street')).toHaveCount(0);
  await expect(page.getByText('9999999999')).toHaveCount(0);
  await context.close();
});
