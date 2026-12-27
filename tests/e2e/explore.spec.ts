import { expect, test } from '@playwright/test';

test('exploring starts with a clear screen: no "Stuck?" button until you are stuck', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByRole('button', { name: /Stuck\?/ })).toBeHidden();
  await expect(page.getByRole('status')).toBeHidden();
});
