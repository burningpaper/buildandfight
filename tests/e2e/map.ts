import { expect, type Page } from '@playwright/test';

/** On the level map: tap a level's stop (Green Hills unless told otherwise). */
export async function pickLevel(page: Page, name = 'Green Hills'): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^(Level \\d+|Boss fight), ${name}\\.`) }).click();
}
