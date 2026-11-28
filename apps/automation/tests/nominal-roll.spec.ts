import ExcelJS from 'exceljs';
import { READER_LOGIN, READER_PASSWORD } from '../env.js';
import { resetProgrammes } from './db.js';
import { expect, signIn, test } from './fixtures.js';
import { adminApi, seedNominalRollData, type RollFixture } from './seed.js';

/**
 * Nominal Roll (Exam Preparation menu). The tests run in order and build on each other: the roll is
 * generated with Auto, changed by hand, saved, reloaded, and generated again.
 */
test.describe.configure({ mode: 'serial' });

const SCREEN = '/exam-preparation/nominal-roll';
const YEAR = new Date().getFullYear();

let fixture: RollFixture;

test.beforeAll(async () => {
  await resetProgrammes(); // also clears the subjects, students and rolls that hang off programmes
  fixture = await seedNominalRollData(YEAR);
});

/** An Excel workbook in the layout the arrear upload reads. */
async function arrearsWorkbook(rows: (string | number)[][]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Arrears');
  sheet.addRow(['Register no', 'Subject code', 'Subject year', 'Kind']);
  rows.forEach((r) => sheet.addRow(r));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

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

test('Export downloads the saved roll as an Excel file', async ({ page }) => {
  await page.goto(SCREEN);
  await expect(page.getByRole('button', { name: 'Export' })).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export' }).click()]);
  expect(download.suggestedFilename()).toBe('nominal-roll.xlsx');
});

test('Export waits until there is something saved to export', async ({ page }) => {
  await page.goto(SCREEN);
  await tick(page, 'Roll Student B', 'RS2').check();
  await expect(page.getByRole('button', { name: 'Export' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel' }).click();
});

test('a save is refused when someone else changed the roll after it was opened', async ({ page }) => {
  await page.goto(SCREEN);
  await tick(page, 'Roll Student B', 'RS2').check();

  // Someone else changes a student on the other screen in the meantime.
  const api = await adminApi();
  const screen = await api.get<{ filter: { cycleId: number; batchYear: number; branchId: number } }>('/nominal-roll/screen');
  const f = screen.filter;
  const current = await api.get<{ version: string | null; students: { studentId: number; semesterNo: number; subjects: { subjectId: number; kind: string; origin: string }[] }[] }>(
    `/nominal-roll?cycleId=${f.cycleId}&batchYear=${f.batchYear}&branchId=${f.branchId}`,
  );
  // Saving the same roll again is enough to mark it as changed.
  await api.put('/nominal-roll', {
    ...f,
    version: current.version,
    students: current.students.map((s) => ({ studentId: s.studentId, semesterNo: s.semesterNo, subjects: s.subjects.map((x) => ({ subjectId: x.subjectId, kind: x.kind, origin: x.origin })) })),
  });
  await api.close();

  await save(page).click();
  await expect(page.getByRole('alert')).toContainText('changed by someone else');
  await expect(status(page)).toHaveText('EDITING');
  await page.reload();
  await expect(tick(page, 'Roll Student B', 'RS2')).not.toBeChecked();
});

test('arrears can be added from an Excel file, and rows with errors are reported', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'Import arrears' }).click();
  const buffer = await arrearsWorkbook([
    ['RA001', 'RS3', YEAR - 1, 'Arrear'], // fine
    ['RA001', 'NOPE', YEAR - 1, 'Arrear'], // no such subject
    ['XX999', 'RS3', YEAR - 1, 'Arrear'], // no such student
  ]);
  await page.getByLabel('Excel file of arrear and improvement subjects').setInputFiles({
    name: 'arrears.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer,
  });

  await page.getByRole('button', { name: 'Check file' }).click();
  await expect(page.getByText('Checked. 3 rows · 1 fine (0 already on the roll) · 2 with errors')).toBeVisible();
  await expect(page.getByText('Row 3: No subject "NOPE"')).toBeVisible();
  await expect(page.getByText('Row 4: "XX999" is not a student of this batch and branch.')).toBeVisible();
  // Nothing is added while there are errors, unless the good rows are explicitly allowed through.
  await expect(page.getByRole('button', { name: 'Add to roll' })).toBeDisabled();

  await page.getByLabel('Skip rows with errors').check();
  await page.getByRole('button', { name: 'Add to roll' }).click();
  await expect(page.getByText(/^Added\./)).toBeVisible();
  await expect(page.getByText('RS3', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('2 students · 3 registrations')).toBeVisible();
});

test('a read-only user can see the roll but not change it', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, READER_LOGIN, READER_PASSWORD);

  await page.goto(SCREEN);
  await expect(page.getByText('2 students · 3 registrations')).toBeVisible();
  await expect(tick(page, 'Roll Student A', 'RS2')).toBeDisabled();
  for (const name of ['Auto', 'Save', 'Cancel', 'Import arrears']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await context.close();
});
