import { emptyStaff } from '@ems/shared';
import { READER_LOGIN, READER_PASSWORD } from '../env.js';
import { resetProgrammes } from './db.js';
import { expect, signIn, test } from './fixtures.js';
import { adminApi, saveNominalRoll, seedNominalRollData } from './seed.js';

/**
 * Examiner Appointments (Exam Preparation menu). The seeded roll registers RS1 and RS2 for two students each and RS3
 * for one (arrear). The tests run in order: an examiner is appointed for RS1, changed, printed and removed.
 */
test.describe.configure({ mode: 'serial' });

const SCREEN = '/exam-preparation/examiner-appointments';
const YEAR = new Date().getFullYear();
const EXAMINER = 'EX Test Examiner';
const PHONE = '8888877777';
let examinerId = 0;

test.beforeAll(async () => {
  await resetProgrammes();
  await saveNominalRoll(await seedNominalRollData(YEAR));
  const api = await adminApi();
  try {
    const staff = await api.post<{ id: number }>('/staff', {
      ...emptyStaff(), name: EXAMINER, designation: 'Associate Professor', collegePhone: PHONE, valuationUg: true,
    });
    examinerId = staff.id;
  } finally {
    await api.close();
  }
});

test.afterAll(async () => {
  const api = await adminApi();
  try {
    await resetProgrammes();
    if (examinerId > 0) await api.delete(`/staff/${examinerId}`);
  } finally {
    await api.close();
  }
});

type Page = import('@playwright/test').Page;
const subjectRow = (page: Page, code: string) => page.getByRole('region', { name: 'Subjects' }).getByRole('row', { name: new RegExp(code) });
const panel = (page: Page) => page.getByRole('region', { name: 'Appointments' });
const save = (page: Page) => panel(page).getByRole('button', { name: 'Save', exact: true });

test('lists the subjects students registered for, with the number of scripts', async ({ page }) => {
  await page.goto(SCREEN);
  await expect(subjectRow(page, 'RS1')).toContainText('2');
  await expect(subjectRow(page, 'RS3')).toContainText('1');
  await expect(page.getByRole('region', { name: 'Subjects' }).getByText('RS4')).toHaveCount(0); // nobody registered
});

test('an examiner can be appointed; the reference number is made up', async ({ page }) => {
  await page.goto(SCREEN);
  await subjectRow(page, 'RS1').click();
  await panel(page).getByRole('button', { name: 'Appoint examiner' }).click();
  await expect(page.getByLabel('Reference number')).toHaveAttribute('placeholder', `EXA/${YEAR}/001`);
  await page.getByLabel('Find an examiner').fill('EX Test');
  await page.getByLabel('Examiner', { exact: true }).selectOption({ index: 1 });
  await page.getByLabel('Valuation date').fill(`${YEAR + 1}-02-10`);
  await save(page).click();
  await expect(subjectRow(page, 'RS1')).toContainText(EXAMINER);
  await expect(subjectRow(page, 'RS1')).toContainText(`EXA/${YEAR}/001`);
  await expect(subjectRow(page, 'RS1')).toContainText(PHONE);
  await expect(subjectRow(page, 'RS1')).toContainText(`10-02-${YEAR + 1}`);
});

test('the same examiner cannot be appointed twice for a subject', async ({ page }) => {
  await page.goto(SCREEN);
  await subjectRow(page, 'RS1').click();
  await panel(page).getByRole('button', { name: 'Appoint examiner' }).click();
  await page.getByLabel('Find an examiner').fill('EX Test');
  await page.getByLabel('Examiner', { exact: true }).selectOption({ index: 1 });
  await save(page).click();
  await expect(page.getByText('This examiner is already appointed for this subject')).toBeVisible();
});

test('fewer scripts than the whole subject can be given', async ({ page }) => {
  await page.goto(SCREEN);
  await subjectRow(page, 'RS1').click();
  await panel(page).getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel(/^Scripts/).fill('1');
  await save(page).click();
  await expect(panel(page).getByText(/1 scripts/)).toBeVisible();
});

test('the board and theory filters narrow the list', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Subject type').selectOption('OTHER');
  await expect(page.getByRole('region', { name: 'Subjects' }).getByText('No subjects match these filters.')).toBeVisible();
  await page.getByLabel('Subject type').selectOption('THEORY');
  await expect(subjectRow(page, 'RS1')).toBeVisible();
});

test('Print letter sends one A4 page with the examiner and subject', async ({ page }) => {
  await page.goto(SCREEN);
  await subjectRow(page, 'RS1').click();
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await panel(page).getByRole('button', { name: 'Print letter' }).click();
  const sheet = page.locator('.page-application .application-sheet');
  await expect(sheet).toHaveCount(1);
  await expect(sheet).toContainText(EXAMINER);
  await expect(sheet).toContainText(`EXA/${YEAR}/001`);
  await expect(sheet).toContainText('RS1');
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length).toBe(1);
});

test('a read-only user sees the appointment but not the phone number', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, READER_LOGIN, READER_PASSWORD);
  await page.goto(SCREEN);
  await expect(subjectRow(page, 'RS1')).toContainText(EXAMINER);
  await expect(page.getByText(PHONE)).toHaveCount(0);
  await subjectRow(page, 'RS1').click();
  await expect(page.getByRole('button', { name: 'Appoint examiner' })).toHaveCount(0);
  await context.close();
});

test('an appointment can be deleted', async ({ page }) => {
  await page.goto(SCREEN);
  await subjectRow(page, 'RS1').click();
  page.once('dialog', (d) => void d.accept());
  await panel(page).getByRole('button', { name: 'Delete' }).click();
  await expect(panel(page).getByText('No examiner has been appointed for this subject yet.')).toBeVisible();
});
