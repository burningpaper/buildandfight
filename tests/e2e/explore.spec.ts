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

test('driving into the hilltop chest finds the drill, and "Fit it now" brings it to the garage', async ({ browser }) => {
  test.setTimeout(60_000);
  const first = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  const page = await first.newPage();
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();

  // Hold "right" up the hill until the chest pops open.
  await page.keyboard.down('ArrowRight');
  const found = page.getByRole('dialog', { name: 'The drill!' });
  await expect(found).toBeVisible({ timeout: 25_000 });
  await page.keyboard.up('ArrowRight');
  await expect(found.getByRole('button', { name: 'Keep driving' })).toBeFocused();

  await found.getByRole('button', { name: 'Fit it now' }).click();
  await expect(page.getByRole('heading', { name: 'Your vehicle' })).toBeAttached();
  const drill = page.getByRole('button', { name: /^Drill, just found:/ });
  await expect(drill).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.part-tile.is-new')).toHaveCount(1);
  await first.close();

  // A brand-new browser has no cache: only the server's save can know about the drill.
  const second = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  const again = await second.newPage();
  await again.goto('/');
  await again.getByRole('radio', { name: 'Player 1' }).click();
  await again.getByRole('button', { name: 'Play alone' }).click();
  await expect(again.getByRole('button', { name: /^Drill:/ })).toBeVisible();
  // Player 2 never opened it: their drill is still waiting in the chest.
  await again.getByRole('button', { name: 'Back to start' }).click();
  await again.getByRole('radio', { name: 'Player 2' }).click();
  await again.getByRole('button', { name: 'Play alone' }).click();
  await expect(again.getByRole('button', { name: 'Drill, not found yet' })).toBeVisible();
  await second.close();
});

test('starting the level again asks first, and "Keep going" changes nothing', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();

  const restart = page.getByRole('button', { name: 'Start the level again' });
  await restart.click();
  const ask = page.getByRole('alertdialog', { name: 'Start the level again?' });
  await expect(ask).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Keep going' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(ask).toBeHidden();

  await restart.click();
  await ask.getByRole('button', { name: 'Start again' }).click();
  await expect(ask).toBeHidden();
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
});
