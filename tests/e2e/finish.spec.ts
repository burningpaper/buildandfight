import { pickLevel } from './map.ts';
import { expect, test } from '@playwright/test';

/**
 * The whole of Green Hills in a real browser, played like a child would:
 * hold right and fire, keep driving past found parts, and tap "Stuck?" when
 * it appears. Reaching the gate shows the level-complete card.
 */
test('driving to the gate finishes Green Hills, and the card leads back to the garage', async ({ page }) => {
  // Green Hills is about 1,100 m: two to three minutes of real driving.
  test.setTimeout(420_000);
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page);
  await expect(page.getByRole('button', { name: 'Back to the garage' })).toBeVisible();

  const hold = async () => {
    await page.keyboard.down('ArrowRight');
    await page.keyboard.down('KeyF');
  };
  const keepDriving = page.getByRole('button', { name: 'Keep driving' });
  const stuck = page.getByRole('button', { name: /Stuck\?/ });
  const done = page.getByRole('dialog', { name: 'Level complete!' });
  await hold();
  const deadline = Date.now() + 380_000;
  while (Date.now() < deadline && !(await done.isVisible())) {
    if (await keepDriving.isVisible()) await keepDriving.click();
    if (await stuck.isVisible()) await stuck.click();
    await hold();
    await page.waitForTimeout(400);
  }
  await expect(done).toBeVisible();
  await expect(done).toContainText('Green Hills');
  await expect(done).toContainText('Whispering Woods is open!');
  await expect(done.getByRole('button')).toBeFocused();
  await done.getByRole('button', { name: 'Back to the map' }).click();
  // Back on the map, Green Hills has its tick, and it opened both the Woods and Dusty Dunes.
  await expect(page.getByRole('heading', { name: 'Pick a level' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Level 1, Green Hills\..* Finished\./ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Level 2, Whispering Woods\./ })).not.toHaveAttribute('aria-disabled');
  await expect(page.getByRole('button', { name: /^Level 3, Dusty Dunes\./ })).not.toHaveAttribute('aria-disabled');
});

/**
 * Runs after the test above has opened Dusty Dunes (the e2e suite shares one
 * data folder). The desert says who it is with its cards, then takes them away.
 */
test('Dusty Dunes opens with its level cards, which slide away on their own', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Player 1' }).click();
  await page.getByRole('button', { name: 'Play alone' }).click();
  await page.getByRole('button', { name: 'Go and explore' }).click();
  await pickLevel(page, 'Dusty Dunes');
  const cards = page.getByRole('status', { name: /^Level 3, Dusty Dunes\./ });
  await expect(cards).toBeVisible();
  await expect(cards).toContainText(/paddle wheels/i);
  await expect(cards).toHaveCount(0, { timeout: 8_000 });
});
