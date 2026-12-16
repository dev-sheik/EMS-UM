import { type Locator, type Page } from '@playwright/test';
import { READER_LOGIN, READER_PASSWORD } from '../env.js';
import { resetProgrammes } from './db.js';
import { expect, signIn, test } from './fixtures.js';

/**
 * Programmes & Branches (Setup menu). The tests run in order and build on each other:
 * a level is created first, then a category and a branch under it, then clone and delete.
 */
test.describe.configure({ mode: 'serial' });

// Start from an empty Programmes & Branches every time the suite runs, also when re-run from the UI.
test.beforeAll(resetProgrammes);

const SCREEN = '/setup/programmes-branches';

const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const status = (page: Page) => page.getByRole('status');

/** "rgb(12, 34, 56)" or "rgba(...)" to numbers. */
function parseRgb(value: string): [number, number, number] {
  const m = value.match(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/);
  if (!m) throw new Error(`Could not read the colour "${value}"`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between a button's text and its own background. */
async function contrastOf(button: Locator): Promise<number> {
  const { color, background } = await button.evaluate((el) => {
    const style = getComputedStyle(el);
    return { color: style.color, background: style.backgroundColor };
  });
  const a = luminance(parseRgb(color));
  const b = luminance(parseRgb(background));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

async function fillLevel(page: Page, code: string, name: string, shortName: string) {
  await page.getByLabel('Code', { exact: true }).fill(code);
  await page.getByLabel('Full name', { exact: true }).fill(name);
  await page.getByLabel('Short name', { exact: true }).fill(shortName);
  await page.getByLabel('Number of years').fill('4');
  await page.getByLabel('Semesters', { exact: true }).fill('8');
}

test('shows an empty screen before anything is added', async ({ page }) => {
  await page.goto(SCREEN);
  await expect(page.getByText('There are no programmes yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'New level' })).toBeVisible();
});

test('starting a new level puts the cursor in the first field and keeps Save readable', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'New level' }).click();

  await expect(page.getByLabel('Code', { exact: true })).toBeFocused();

  // Nothing to save yet: the button is disabled but still legible (not the old faded colour).
  await expect(save(page)).toBeDisabled();
  expect(await contrastOf(save(page))).toBeGreaterThan(3);
  await expect(status(page)).toHaveCount(0);

  // After a change it turns solid, with clearly readable text, and the amber EDITING badge appears.
  await page.getByLabel('Code', { exact: true }).fill('E2E-UG');
  await expect(save(page)).toBeEnabled();
  expect(await contrastOf(save(page))).toBeGreaterThan(4.5);
  await expect(status(page)).toHaveText('EDITING');
});

test('a new level can follow an earlier regulation than its batch year', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'New level' }).click();

  const batch = page.getByRole('textbox', { name: 'Batch' });
  const regulation = page.getByLabel('Regulation year');
  // Editable on a new record; blank means "its own batch year", which the placeholder shows.
  await expect(regulation).toBeEditable();
  await expect(regulation).toHaveValue('');
  await expect(regulation).toHaveAttribute('placeholder', await batch.inputValue());

  // The batch field takes digits only.
  await batch.fill('');
  await batch.pressSequentially('2a0d2x6');
  await expect(batch).toHaveValue('2026');

  // A regulation later than the batch is refused; an earlier one is saved and shown again after a reload.
  await fillLevel(page, 'E2E-REG', 'E2E Regulation Level', 'REG');
  await regulation.fill('2027');
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText('A batch cannot be under a regulation that starts later');

  await regulation.fill('2024');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');
  await page.reload();
  await page.getByRole('button', { name: 'E2E Regulation Level', exact: true }).click();
  await expect(page.getByLabel('Regulation year')).toHaveValue('2024');

  // Leave the suite as it was found.
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('button', { name: 'E2E Regulation Level', exact: true })).toHaveCount(0);
});

test('creates a level and keeps it after a reload', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'New level' }).click();
  await fillLevel(page, 'E2E-UG', 'E2E Under Graduate', 'UG');
  await save(page).click();

  await expect(status(page)).toHaveText('SAVED');
  await expect(page.getByRole('button', { name: 'E2E Under Graduate', exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'E2E Under Graduate', exact: true })).toBeVisible();
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('E2E Under Graduate');
  await expect(page.getByLabel('Number of years')).toHaveValue('4');
});

test('fee amounts accept only digits and a decimal point', async ({ page }) => {
  await page.goto(SCREEN);
  const fee = page.getByLabel('Application fee');
  await fee.pressSequentially('12ab.5x-+e');
  await expect(fee).toHaveValue('12.5');

  // A third decimal is refused, and "8." is kept while the user is still typing.
  await fee.fill('');
  await fee.pressSequentially('8.');
  await expect(fee).toHaveValue('8.');
  await fee.pressSequentially('257');
  await expect(fee).toHaveValue('8.25');
  await page.getByRole('button', { name: 'Cancel' }).click();
});

test('refuses a valuation scheme whose total is not internal plus external', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByLabel('Internal maximum').fill('40');
  await page.getByLabel('External maximum').fill('50');
  await page.getByLabel('Total maximum').fill('100');
  await save(page).click();

  await expect(page.getByRole('alert')).toContainText('Total maximum must equal the internal maximum plus the external maximum');
  await expect(status(page)).toHaveText('EDITING');

  // Fixing the number lets it save.
  await page.getByLabel('External maximum').fill('60');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');
});

test('adds a category and a branch, and shows where each one sits', async ({ page }) => {
  await page.goto(SCREEN);

  await page.getByRole('button', { name: '+ category' }).click();
  await expect(page.getByLabel('Code', { exact: true })).toBeFocused();
  await page.getByLabel('Code', { exact: true }).fill('ENG');
  await page.getByLabel('Full name', { exact: true }).fill('E2E Engineering');
  await expect(page.getByLabel('Programme (parent)')).toHaveValue('E2E Under Graduate');
  await expect(page.getByLabel('Branch', { exact: true })).toHaveValue('Not applicable');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');

  await page.getByRole('button', { name: '+ branch' }).click();
  await page.getByLabel('Code', { exact: true }).fill('CSE');
  await page.getByLabel('Full name', { exact: true }).fill('E2E Computer Science');
  await expect(page.getByLabel('Programme (parent)')).toHaveValue('E2E Under Graduate › E2E Engineering');
  await save(page).click();
  await expect(status(page)).toHaveText('SAVED');

  await expect(page.getByRole('button', { name: /^E2E Computer Science/ })).toBeVisible();
  await expect(page.getByLabel('Branch', { exact: true })).toHaveValue('E2E Computer Science');
});

test('refuses a duplicate code under the same parent', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'E2E Engineering', exact: true }).click();
  await page.getByRole('button', { name: '+ branch' }).click();
  await page.getByLabel('Code', { exact: true }).fill('CSE');
  await page.getByLabel('Full name', { exact: true }).fill('Another branch');
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText('That code is already used here.');
});

test('cannot delete something that still has items under it, but can delete a branch', async ({ page }) => {
  await page.goto(SCREEN);

  // The level has a category under it.
  await page.getByRole('button', { name: 'E2E Under Graduate', exact: true }).click();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Remove what is under it first');

  // A branch has nothing under it, so it can go.
  await page.getByRole('button', { name: /^E2E Computer Science/ }).click();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('button', { name: /^E2E Computer Science/ })).toHaveCount(0);
});

test('clones a level with its configuration', async ({ page }) => {
  await page.goto(SCREEN);
  await page.getByRole('button', { name: 'E2E Under Graduate', exact: true }).click();
  await page.getByRole('button', { name: 'Clone', exact: true }).click();

  await expect(page.getByRole('button', { name: 'E2E Under Graduate (copy)', exact: true })).toBeVisible();
  await expect(page.getByLabel('Code', { exact: true })).toHaveValue('E2E-UG-COPY');
  await expect(page.getByLabel('Number of years')).toHaveValue('4');
  await expect(page.getByLabel('Internal maximum')).toHaveValue('40');
});

test('a read-only user can see the screen but not change anything', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();

  await signIn(page, READER_LOGIN, READER_PASSWORD);

  await page.goto(SCREEN);
  await expect(page.getByRole('button', { name: 'E2E Under Graduate', exact: true })).toBeVisible();
  await expect(page.getByLabel('Full name', { exact: true })).toBeDisabled();
  for (const name of ['New level', 'Save', 'Clone', 'Delete', '+ category']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await context.close();
});
