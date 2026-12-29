import { pickLevel } from './map.ts';
import { expect, test } from '@playwright/test';

test('exploring starts with a clear screen: no "Stuck?" button until you are stuck', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByRole('button', { name: /Stuck\?/ })).toBeHidden();
  await expect(page.locator('.drive-notice')).toBeHidden();
});

test('driving into the hilltop chest finds the drill, and "Fit it now" brings it to the garage', async ({ browser }) => {
  test.setTimeout(90_000);
  const first = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  const page = await first.newPage();
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();

  // Hold "right" and Fire up the hill, through the first fence, until the chest pops open.
  await page.keyboard.down('KeyF');
  await page.keyboard.down('ArrowRight');
  const found = page.getByRole('dialog', { name: 'The drill!' });
  await expect(found).toBeVisible({ timeout: 45_000 });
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
  await pickLevel(page);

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

test('Fire appears only with a cannon fitted, and works while driving', async ({ browser }) => {
  // A fresh browser and Player 2, so other tests' builds don't matter.
  const context = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 2' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);

  const fire = page.locator('[data-control="fire"]');
  const right = page.locator('[data-control="right"]');
  await expect(fire).toBeVisible();
  await expect(page.locator('.health-pill').first()).toContainText('Player 2');
  await expect(page.getByRole('meter', { name: "Player 2's health" })).toHaveAttribute('aria-valuenow', '100');

  // Two fingers at once: one on Drive, one on Fire (spec §6).
  const press = async (button: typeof fire, pointerId: number, type: 'pointerdown' | 'pointerup') =>
    button.dispatchEvent(type, { pointerId, pointerType: 'touch', isPrimary: pointerId === 1, bubbles: true });
  await press(right, 1, 'pointerdown');
  await press(fire, 2, 'pointerdown');
  await expect(right).toHaveClass(/is-held/);
  await expect(fire).toHaveClass(/is-held/);
  await press(fire, 2, 'pointerup');
  await expect(right).toHaveClass(/is-held/);
  await expect(fire).not.toHaveClass(/is-held/);
  await press(right, 1, 'pointerup');

  // Take the cannon off: no Fire button any more.
  await page.getByRole('button', { name: 'Back to the garage' }).click();
  await page.getByRole('button', { name: /^Cannon:/ }).click();
  await page.locator('.mount--remove').first().click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();
  await expect(fire).toHaveCount(0);
  await context.close();
});
