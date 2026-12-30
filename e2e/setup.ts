import { expect, test as setup } from '@playwright/test';
import { ADMIN } from './helpers';
setup('staff sign in', async ({ page }) => {
  await page.goto(`${ADMIN}/orders`); await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel('Email').fill('admin@glowora.local'); await page.getByLabel('Password').fill('wrong-password-1'); await page.getByRole('button', { name: 'Sign in' }).click(); await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('Password').fill('GlowAdmin#2026'); await page.getByRole('button', { name: 'Sign in' }).click(); await expect(page).toHaveURL(`${ADMIN}/orders`); await expect(page.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
  await page.context().storageState({ path: 'e2e/.auth/admin.json' });
});
