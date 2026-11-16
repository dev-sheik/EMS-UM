import { emptyStaff } from '@ems/shared';
import { READER_LOGIN, READER_PASSWORD } from '../env.js';
import { resetProgrammes } from './db.js';
import { expect, signIn, test } from './fixtures.js';
import { adminApi, saveNominalRoll, seedNominalRollData } from './seed.js';

/**
 * Question Paper Setting & Receipts (Exam Preparation menu). The tests run in order and build on each other: RS1 and RS2
 * share the paper code QPX, RS3 has its own (QPY). A setter is asked for set A of QPX, the paper is received and printed.
 */
test.describe.configure({ mode: 'serial' });

const SCREEN = '/exam-preparation/qp-setting-receipts';
const YEAR = new Date().getFullYear();
const SETTER = 'QP Test Setter';
let setterId = 0;

test.beforeAll(async () => {
  await resetProgrammes();
  await saveNominalRoll(await seedNominalRollData(YEAR));
  const api = await adminApi();
  try {
    const screen = await api.get<{ cycleId: number; rows: { subjectId: number; code: string }[] }>('/qp-codes/screen');
    const entries = screen.rows
      .filter((r) => ['RS1', 'RS2', 'RS3'].includes(r.code))
      .map((r) => ({ subjectId: r.subjectId, qpCode: r.code === 'RS3' ? 'QPY' : 'QPX', examDate: '', session: null }));
    await api.put('/qp-codes', { cycleId: screen.cycleId, entries });
    const staff = await api.post<{ id: number }>('/staff', { ...emptyStaff(), name: SETTER, designation: 'Professor', qpSettingUg: true });
    setterId = staff.id;
  } finally {
    await api.close();
  }
});

test.afterAll(async () => {
  const api = await adminApi();
  try {
    // The requests go with the programme data reset; the test setter is removed by its id.
    await resetProgrammes();
    if (setterId > 0) await api.delete(`/staff/${setterId}`);
  } finally {
    await api.close();
  }
});

type Page = import('@playwright/test').Page;
const paperRow = (page: Page, code: string) => page.getByRole('region', { name: 'Papers' }).getByRole('row', { name: new RegExp(code) });
const requests = (page: Page) => page.getByRole('region', { name: 'Requests' });

test('lists each paper once, with subjects that share a code as one paper', async ({ page }) => {
  await page.goto(SCREEN);
  await expect(paperRow(page, 'QPX')).toContainText('(+1)');
  await expect(paperRow(page, 'QPY')).toContainText('RS3');
  await expect(requests(page).getByText('No setter has been asked to set this paper yet.')).toBeVisible();
});

test('a setter can be asked to set a paper, and the request gets the next reference number', async ({ page }) => {
  await page.goto(SCREEN);
  await paperRow(page, 'QPX').click();
  await requests(page).getByRole('button', { name: 'New setting' }).click();
  await expect(page.getByLabel('Set', { exact: true })).toHaveValue('A');
  await expect(page.getByLabel('Reference number')).toHaveAttribute('placeholder', `QPS/${YEAR}/001`);

  await page.getByLabel('Find a setter').fill('QP Test');
  await page.getByLabel('Question paper setter').selectOption({ index: 1 });
  await page.getByLabel('Expected date').fill(`${YEAR + 1}-01-15`);
  await page.getByLabel('Maximum marks').fill('75');
  await requests(page).getByRole('button', { name: 'Save', exact: true }).click();

  await expect(requests(page).getByText(`QPS/${YEAR}/001`)).toBeVisible();
  await expect(requests(page).getByText(SETTER)).toBeVisible();
  await expect(paperRow(page, 'QPX')).toContainText(SETTER);
});

test('the same set cannot be requested twice, a different set can', async ({ page }) => {
  await page.goto(SCREEN);
  await paperRow(page, 'QPX').click();
  await requests(page).getByRole('button', { name: 'New setting' }).click();
  await expect(page.getByLabel('Set', { exact: true })).toHaveValue('B'); // A is taken
  await page.getByLabel('Set', { exact: true }).fill('A');
  await page.getByLabel('Find a setter').fill('QP Test');
  await page.getByLabel('Question paper setter').selectOption({ index: 1 });
  await requests(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('This set of the paper already has a request')).toBeVisible();
  await page.getByLabel('Set', { exact: true }).fill('B');
  await requests(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(requests(page).getByText(`QPS/${YEAR}/002`)).toBeVisible();
});

test('receiving the paper records the date and use; use needs a received date', async ({ page }) => {
  await page.goto(SCREEN);
  await paperRow(page, 'QPX').click();
  await requests(page).getByRole('button', { name: 'Edit' }).first().click();
  await page.getByLabel('Used in the exam?').selectOption('USED');
  await requests(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('only after it is received')).toBeVisible();
  await page.getByLabel('Received on').fill(`${YEAR}-12-20`);
  await requests(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(requests(page).getByText(/received 20-12-/)).toBeVisible();
  await expect(requests(page).getByText('Used', { exact: true })).toBeVisible();
});

test('"Only papers not yet received" hides papers with every request received', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Only papers not yet received').check();
  await expect(paperRow(page, 'QPY')).toBeVisible(); // nobody asked yet
  await expect(paperRow(page, 'QPX')).toBeVisible(); // set B is still out
});

test('a request can be deleted', async ({ page }) => {
  await page.goto(SCREEN);
  await paperRow(page, 'QPX').click();
  page.once('dialog', (d) => void d.accept());
  await requests(page).getByRole('button', { name: 'Delete' }).last().click();
  await expect(requests(page).getByText(`QPS/${YEAR}/002`)).toHaveCount(0);
});

test('Print appointment sends one A4 page with the setter and paper details', async ({ page }) => {
  await page.goto(SCREEN);
  await paperRow(page, 'QPX').click();
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await requests(page).getByRole('button', { name: 'Print appointment' }).first().click();
  const sheet = page.locator('.page-application .application-sheet');
  await expect(sheet).toHaveCount(1);
  await expect(sheet).toContainText('Confidential');
  await expect(sheet).toContainText(SETTER);
  await expect(sheet).toContainText(`QPS/${YEAR}/001`);
  await expect(sheet).toContainText('RS1');
  await expect(sheet).toContainText('3 hours');
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length).toBe(1);
});

test('a read-only user can look but not change anything', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, READER_LOGIN, READER_PASSWORD);
  await page.goto(SCREEN);
  await expect(paperRow(page, 'QPX')).toBeVisible();
  await paperRow(page, 'QPX').click();
  await expect(requests(page).getByText(SETTER)).toBeVisible();
  await expect(page.getByRole('button', { name: 'New setting' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await context.close();
});
