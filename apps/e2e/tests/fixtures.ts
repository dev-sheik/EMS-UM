import { expect, test as base, type Page } from '@playwright/test';
import { ADMIN_LOGIN, ADMIN_PASSWORD } from '../env.js';

/** Signs in through the real sign-in page. */
export async function signIn(page: Page, loginId: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Login ID').fill(loginId);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/$/);
}

/**
 * Every test gets a page that is already signed in as the administrator. Each test signs in
 * itself because a sign-in session is single-use and cannot be shared between browser windows.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await signIn(page, ADMIN_LOGIN, ADMIN_PASSWORD);
    await use(page);
  },
});

export { expect };
